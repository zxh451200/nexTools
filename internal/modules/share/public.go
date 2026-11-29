package share

import (
	"crypto/hmac"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"math/big"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"nextools/core/response"
	"nextools/core/tenant"
)

// public.go 是 TOOLS.md ㉑「结果分享短链 + 可分享结果页」「收藏/历史云同步」与 ⑦「批量短链」的匿名通道：
// 匿名可写、可读，写进来的东西任何拿到 code 的人都能看到，所以容量与内容都要卡死。
// 云同步要能「覆盖同一条」，又不能凭空长出账号体系，所以用一次性管理码：创建时发一次，之后只有持码人能改。

const (
	maxPayloadRunes = 20000                                                     // 上限按字符数算，不按字节，免得中文用户被"20000 字节"绕晕
	codeLen         = 8                                                         // 短链长度
	codeAlphabet    = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz" // 去掉 0O1lIi 这类会念错/抄错的形近字符
	kindsAllowed    = "url|result|vault"
	manageKeyBytes  = 16 // 16 字节 → 32 个十六进制字符：不是登录口令，只是「谁有资格覆盖这一条」的凭证
)

var allowedKinds = strings.Split(kindsAllowed, "|")

type publicService struct{ svc *Service }

func NewPublicService(svc *Service) *publicService { return &publicService{svc: svc} }

// genCode 从 crypto/rand 取字符，避免用 math/rand 导致可预测（短链不是秘密，但可预测会被批量枚举）。
func genCode(n int) (string, error) {
	out := make([]byte, n)
	max := big.NewInt(int64(len(codeAlphabet)))
	for i := 0; i < n; i++ {
		idx, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		out[i] = codeAlphabet[idx.Int64()]
	}
	return string(out), nil
}

// genManageKey 必须走 crypto/rand：可预测的管理码等于把「任何人可覆盖」写进设计里。
func genManageKey() (string, error) {
	buf := make([]byte, manageKeyBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

// normalizeCode 允许用户粘整条短链、#s= 形式或裸 code，一律收敛成 8 位串。
func normalizeCode(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", errors.New("empty")
	}
	if u, err := url.Parse(s); err == nil && u.Host != "" {
		s = strings.TrimPrefix(u.EscapedPath(), "/")
		if i := strings.LastIndex(s, "/"); i >= 0 {
			s = s[i+1:]
		}
		if frag := strings.TrimPrefix(u.Fragment, "s="); u.Fragment != "" && frag != u.Fragment {
			s = frag // tools.html#s=CODE
		}
	}
	s = strings.TrimPrefix(s, "s=")
	if utf8.RuneCountInString(s) != codeLen {
		return "", errors.New("length")
	}
	for _, r := range s {
		if !strings.ContainsRune(codeAlphabet, r) {
			return "", errors.New("charset")
		}
	}
	return s, nil
}

// checkShareURL 只挡伪协议与空白，不要求公网可达：短链指向内网地址是用户自己的选择，
// 真正危险的是 javascript:/data: 这种「点开后在本机执行」的形态。
func checkShareURL(raw string) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return errors.New("无法解析")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return errors.New("必须是 http/https 完整地址")
	}
	if u.Host == "" {
		return errors.New("缺少主机名")
	}
	if u.User != nil {
		return errors.New("地址里不能带账号密码")
	}
	return nil
}

// payloadProblem 把「这种 kind 的内容能不能存」收在一处：Create 与 Update 共用同一判定，
// 否则会出现「新建卡得严、覆盖更新却能塞脏数据」的不对称口径。
func payloadProblem(kind, payload string) (string, string, bool) {
	if payload == "" {
		return "portal.share_empty", "", true
	}
	if utf8.RuneCountInString(payload) > maxPayloadRunes {
		return "portal.share_too_large", strconv.Itoa(maxPayloadRunes), true
	}
	switch kind {
	case "url":
		if err := checkShareURL(payload); err != nil {
			return "portal.share_bad_url", err.Error(), true
		}
	case "vault":
		// 收藏快照是要被前端 JSON.parse 回来写进 localStorage 的；存进去就先验合法，
		// 比恢复时才发现「码是对的、内容打不开」有用得多。
		if !json.Valid([]byte(payload)) {
			return "portal.share_bad_json", "", true
		}
	}
	return "", "", false
}

// failPayload 让两个入口用同一种方式报错：无占位符的文案不能多传参数，否则 fmt 会甩出 %!(EXTRA…)。
func failPayload(c *gin.Context, key, arg string) {
	if arg == "" {
		response.Fail(c, response.BadRequest(key))
		return
	}
	response.Fail(c, response.BadRequest(key, arg))
}

func clipTool(raw string) string {
	t := strings.TrimSpace(raw)
	if utf8.RuneCountInString(t) > 80 {
		return ""
	}
	return t
}

// Create 匿名写入：kind=url 存一个跳转地址，kind=result 存一段结果文本，kind=vault 存一份收藏/历史快照。
func (p *publicService) Create(c *gin.Context) {
	var r struct {
		Kind    string `json:"kind"`
		Payload string `json:"payload"`
		Tool    string `json:"tool"`
	}
	if !response.BindJSON(c, &r) {
		return
	}
	kind := strings.TrimSpace(r.Kind)
	if !validKind(kind) {
		response.Fail(c, response.BadRequest("portal.share_bad_kind", kindsAllowed))
		return
	}
	payload := strings.TrimRight(r.Payload, "\r\n")
	if key, arg, bad := payloadProblem(kind, payload); bad {
		failPayload(c, key, arg)
		return
	}
	tool := clipTool(r.Tool)

	ctx := tenant.With(c.Request.Context(), tenant.DefaultID)
	var code string
	for attempt := 0; attempt < 6; attempt++ {
		got, err := genCode(codeLen)
		if err != nil {
			response.Fail(c, response.Internal().Wrap(err))
			return
		}
		code = got
		var n int64
		if err := p.svc.db.WithContext(ctx).Model(&Share{}).Where("code = ?", code).Count(&n).Error; err != nil {
			response.Fail(c, response.Internal().Wrap(err))
			return
		}
		if n == 0 {
			break
		}
		code = ""
	}
	if code == "" {
		response.Fail(c, response.BadRequest("portal.share_busy"))
		return
	}
	manageKey, err := genManageKey()
	if err != nil {
		response.Fail(c, response.Internal().Wrap(err))
		return
	}

	row := Share{Code: code, Kind: kind, Tool: tool, Payload: payload, ManageKey: manageKey, Hits: 0}
	if err := p.svc.db.WithContext(ctx).Create(&row).Error; err != nil {
		response.Fail(c, response.Internal().Wrap(err))
		return
	}
	api := absolute(c, "/api/v1/portal/share/"+code)
	response.OK(c, gin.H{
		"code":      code,
		"kind":      kind,
		"tool":      tool,
		"shareUrl":  api,
		"pageUrl":   absolute(c, "/tools.html#s="+code),
		"hits":      0,
		"createdAt": row.CreatedAt.Format(time.RFC3339),
		"manageKey": manageKey,
		"limit":     "内容明文存在本站，任何拿到这条链接的人都能读；不要放密码、令牌或个人敏感信息。单条不超过 20000 字符。管理码只在这次返回，丢了就再也无法覆盖同一条。",
	})
}

// Update 是无账号同步的写回通道：凭创建时发的一次性管理码覆盖同一条记录的内容。
// 比对用 hmac.Equal 定长比较；旧数据（加列之前建的）没有管理码，一律拒绝覆盖而不是「无码即放行」。
func (p *publicService) Update(c *gin.Context) {
	code, err := normalizeCode(c.Param("code"))
	if err != nil {
		response.Fail(c, response.BadRequest("portal.share_bad_code", codeLen))
		return
	}
	var r struct {
		Payload   string `json:"payload"`
		ManageKey string `json:"manageKey"`
		Tool      string `json:"tool"`
	}
	if !response.BindJSON(c, &r) {
		return
	}
	ctx := tenant.With(c.Request.Context(), tenant.DefaultID)
	var row Share
	if err := p.svc.db.WithContext(ctx).Where("code = ?", code).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.Fail(c, response.BadRequest("portal.share_not_found"))
			return
		}
		response.Fail(c, response.Internal().Wrap(err))
		return
	}
	if row.ManageKey == "" {
		response.Fail(c, response.BadRequest("portal.share_no_key"))
		return
	}
	if !hmac.Equal([]byte(row.ManageKey), []byte(strings.TrimSpace(r.ManageKey))) {
		response.Fail(c, response.BadRequest("portal.share_bad_key"))
		return
	}
	payload := strings.TrimRight(r.Payload, "\r\n")
	if key, arg, bad := payloadProblem(row.Kind, payload); bad {
		failPayload(c, key, arg)
		return
	}
	updates := map[string]any{"payload": payload, "tool": clipTool(r.Tool)}
	if err := p.svc.db.WithContext(ctx).Model(&Share{}).Where("id = ?", row.ID).Updates(updates).Error; err != nil {
		response.Fail(c, response.Internal().Wrap(err))
		return
	}
	// 表达式更新不会刷新内存里的时间戳，重读一次才能把真的 updatedAt 回给前端。
	var fresh Share
	if err := p.svc.db.WithContext(ctx).Where("id = ?", row.ID).First(&fresh).Error; err == nil {
		row = fresh
	}
	response.OK(c, gin.H{
		"code":      row.Code,
		"kind":      row.Kind,
		"tool":      row.Tool,
		"hits":      row.Hits,
		"updatedAt": row.UpdatedAt.Format(time.RFC3339),
		"shareUrl":  absolute(c, "/api/v1/portal/share/"+row.Code),
		"limit":     "覆盖式更新：只有持有管理码的人能改这条记录；内容仍然明文存储，任何拿到短码的人都能读。",
	})
}

// Get 匿名读取：每次命中都 +1，读不到就明确说读不到（不区分「不存在」和「已删除」，那没有额外信息量）。
// 这里绝不回吐 ManageKey：读取通道是公开的，持码人只能从创建响应里拿到它。
func (p *publicService) Get(c *gin.Context) {
	code, err := normalizeCode(c.Param("code"))
	if err != nil {
		response.Fail(c, response.BadRequest("portal.share_bad_code", codeLen))
		return
	}
	ctx := tenant.Skip(c.Request.Context())
	var row Share
	q := p.svc.db.WithContext(ctx).Where("code = ?", code)
	if err := q.First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.Fail(c, response.BadRequest("portal.share_not_found"))
			return
		}
		response.Fail(c, response.Internal().Wrap(err))
		return
	}
	if err := p.svc.db.WithContext(ctx).Model(&Share{}).Where("id = ?", row.ID).UpdateColumn("hits", gorm.Expr("hits + 1")).Error; err != nil {
		// 计数失败不该让读取失败：数据已经拿到了，照常返回。
		_ = err
	}
	response.OK(c, gin.H{
		"code":      row.Code,
		"kind":      row.Kind,
		"tool":      row.Tool,
		"payload":   row.Payload,
		"hits":      row.Hits + 1,
		"createdAt": row.CreatedAt.Format(time.RFC3339),
		"updatedAt": row.UpdatedAt.Format(time.RFC3339),
		"shareUrl":  absolute(c, "/api/v1/portal/share/"+row.Code),
	})
}

func validKind(k string) bool {
	for _, v := range allowedKinds {
		if v == k {
			return true
		}
	}
	return false
}

// absolute 把站内路径拼成绝对地址；Host 用请求自己的 Host，反向代理时要靠 X-Forwarded-Host 由框架处理。
func absolute(c *gin.Context, path string) string {
	scheme := "http"
	if c.Request.TLS != nil || strings.EqualFold(c.GetHeader("X-Forwarded-Proto"), "https") {
		scheme = "https"
	}
	return scheme + "://" + c.Request.Host + path
}
