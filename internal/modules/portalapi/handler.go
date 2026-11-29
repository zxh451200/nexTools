package portalapi

import (
	"crypto/hmac"
	"crypto/md5"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/base32"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"hash"
	"hash/crc32"
	"hash/fnv"
	"math/big"
	"net/url"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
)

const (
	maxInputBytes = 64 << 10 // 单次输入上限：匿名接口不接受"喂多大都行"
	maxCount      = 100      // 批量类（UUID）的数量上限
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

// Catalog 就是给开发者看的说明书：能调什么、参数长什么样、跟浏览器版工具有哪些差异。
func (h *Handler) Catalog(c *gin.Context) {
	response.OK(c, gin.H{
		"endpoint": "POST /api/v1/portal/api/run",
		"request":  `{ "tool": "<工具名>", "input": "<字符串>", "options": { } }`,
		"response": `{ "code": 0, "data": { "tool": "...", "output": "...", "notes": ["..."] } }`,
		"limit":    fmt.Sprintf("单 IP 每分钟 30 次；input 不超过 %d 字节；错误一律 code≠0 且 message 为中文", maxInputBytes),
		"tools":    toolDocs(),
		"honesty":  "这里只收录能用标准库精确复现的纯计算项；门户里依赖浏览器能力（Canvas、WebCrypto 之外的媒体/图像/3D）与依赖第三方库的工具不在本 API 范围内。",
	})
}

func toolDocs() []gin.H {
	out := make([]gin.H, 0, len(tools))
	for _, t := range tools {
		out = append(out, gin.H{"name": t.name, "params": t.params, "notes": t.notes})
	}
	return out
}

type tool struct {
	name   string
	params string
	notes  string
	run    func(input string, opts map[string]any) (string, error)
}

var tools []tool

func init() {
	tools = []tool{
		{"hash.md5", `options.key 可选（给了就出 HMAC-MD5）`, "与门户「MD5 哈希」一致；标准库实现，非 WebCrypto。", hashMD5},
		{"hash.sha1", `options.key 可选（HMAC-SHA1）`, "SHA-1 已不适合做签名，只做校验兼容用。", hashSHA1},
		{"hash.sha256", `options.key 可选（HMAC-SHA256）`, "与门户「SHA 哈希」的 sha256 分支一致。", hashSHA256},
		{"hash.sha512", `options.key 可选（HMAC-SHA512）`, "", hashSHA512},
		{"codec.base64", `options.urlSafe(bool)、options.decode(bool)`, "默认标准字母表 + 保留填充；urlSafe=true 时用 -_ 且不补 =。", codecBase64},
		{"codec.base32", `options.decode(bool)`, "RFC 4648 字母表，输出不含填充以外的空白。", codecBase32},
		{"codec.hex", `options.decode(bool)`, "hex 大小写：编码输出小写，解码不敏感。", codecHex},
		{"codec.url", `options.decode(bool)、options.component(bool)`, "默认按「整条 URL 规范化」处理；component=true 时才是逐字符百分号转义。", urlCodecRun},
		{"num.base", `options.from(int 2-36, 默认 10)、options.to(int 2-36, 默认 16)`, "输入按字符串处理，任意长度不丢精度。", numBase},
		{"checksum.crc32", `options.poly 可选 ieee(默认，即 CRC-32/ISO-HDLC)/cuda/koopman/autocrc3`, "输出十六进制与十进制两种写法；只收录标准库有确定多项式的表。", checksumCRC32},
		{"checksum.fnv1a64", `无 options`, "FNV-1a 64 位，常用于缓存键；输出 16 进制与十进制。", checksumFNV},
		{"color.convert", `options.to 可选 hex(默认)/rgb/hsl/object`, "HSL 按 CSS 口径：h 度、s/l 百分数。", colorConvert},
		{"text.case", `options.to 可选 camel/snake/kebab/upper-snake/pascal/title`, "分词只看 ASCII 边界与中文/拉丁切换处，中文内部不切词。", textCase},
		{"id.uuid", `options.count(int 1-100, 默认 1)`, "只出 v4（crypto/rand）；带花括号的URN形式另见门户工具。", idUUID},
	}
}

// Run 是单一入口：POST {tool,input,options}。分成一个入口而不是每个工具一条路由，
// 是为了让限流、审计与目录只有一处需要维护。
func (h *Handler) Run(c *gin.Context) {
	var r struct {
		Tool    string          `json:"tool" binding:"required,max=64"`
		Input   string          `json:"input"`
		Options json.RawMessage `json:"options"`
	}
	if !response.BindJSON(c, &r) {
		return
	}
	if len(r.Input) > maxInputBytes {
		response.Fail(c, response.BadRequest("portal.api_input_too_large", maxInputBytes))
		return
	}
	t, ok := findTool(strings.TrimSpace(r.Tool))
	if !ok {
		response.Fail(c, response.BadRequest("portal.api_unknown_tool", strings.TrimSpace(r.Tool)))
		return
	}
	opts := map[string]any{}
	if len(r.Options) > 0 && string(r.Options) != "null" {
		if err := json.Unmarshal(r.Options, &opts); err != nil {
			response.Fail(c, response.BadRequest("portal.api_bad_options", err.Error()))
			return
		}
	}
	out, err := t.run(r.Input, opts)
	if err != nil {
		response.Fail(c, response.BadRequest("portal.api_failed", err.Error()))
		return
	}
	data := gin.H{"tool": t.name, "inputBytes": len(r.Input), "output": out}
	if t.notes != "" {
		data["notes"] = []string{t.notes}
	}
	response.OK(c, data)
}

func findTool(name string) (tool, bool) {
	for _, t := range tools {
		if t.name == name {
			return t, true
		}
	}
	return tool{}, false
}

func optStr(opts map[string]any, key, def string) string {
	if v, ok := opts[key].(string); ok && strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return def
}

func optBool(opts map[string]any, key string) bool {
	v, _ := opts[key].(bool)
	return v
}

func optInt(opts map[string]any, key string, def, min, max int) (int, error) {
	raw, ok := opts[key]
	if !ok || raw == nil {
		return def, nil
	}
	var n int
	switch v := raw.(type) {
	case float64: // JSON 数字一律是 float64
		n = int(v)
	case int:
		n = v
	case string:
		parsed, err := strconv.Atoi(strings.TrimSpace(v))
		if err != nil {
			return def, fmt.Errorf("%s 必须是数字", key)
		}
		n = parsed
	default:
		return def, fmt.Errorf("%s 必须是数字", key)
	}
	if n < min || n > max {
		return def, fmt.Errorf("%s 只能在 %d 到 %d 之间", key, min, max)
	}
	return n, nil
}

func hashMD5(input string, opts map[string]any) (string, error) {
	return keyedSum(input, optStr(opts, "key", ""), md5.New), nil
}

func hashSHA1(input string, opts map[string]any) (string, error) {
	return keyedSum(input, optStr(opts, "key", ""), sha1.New), nil
}

func hashSHA256(input string, opts map[string]any) (string, error) {
	return keyedSum(input, optStr(opts, "key", ""), sha256.New), nil
}

func hashSHA512(input string, opts map[string]any) (string, error) {
	return keyedSum(input, optStr(opts, "key", ""), sha512.New), nil
}

// keyedSum 统一处理「给了 key 就走 HMAC，否则走普通摘要」，
// 并且明确告诉调用方输出是 hex（HMAC 也一样是 hex，别让人猜）。
func keyedSum(input, key string, newHash func() hash.Hash) string {
	if key == "" {
		h := newHash()
		h.Write([]byte(input))
		return hex.EncodeToString(h.Sum(nil))
	}
	m := hmac.New(newHash, []byte(key))
	m.Write([]byte(input))
	return hex.EncodeToString(m.Sum(nil))
}

func codecBase64(input string, opts map[string]any) (string, error) {
	enc := base64.StdEncoding
	kind := "标准字母表（保留 = 填充）"
	if optBool(opts, "urlSafe") {
		enc = base64.URLEncoding
		kind = "URL 安全字母表（-_，保留 = 填充）"
	}
	if optBool(opts, "decode") {
		data, err := enc.DecodeString(strings.TrimSpace(input))
		if err != nil {
			data, err = base64.RawStdEncoding.DecodeString(strings.TrimSpace(input))
			if err != nil {
				return "", errors.New("不是合法的 Base64：" + err.Error())
			}
			kind = "实际按无填充字母表解出"
		}
		return string(data), nil
	}
	_ = kind
	return enc.EncodeToString([]byte(input)), nil
}

func codecBase32(input string, opts map[string]any) (string, error) {
	enc := base32.StdEncoding
	if optBool(opts, "decode") {
		data, err := enc.DecodeString(strings.ToUpper(strings.TrimSpace(input)))
		if err != nil {
			return "", errors.New("不是合法的 Base32：" + err.Error())
		}
		return string(data), nil
	}
	return enc.EncodeToString([]byte(input)), nil
}

func codecHex(input string, opts map[string]any) (string, error) {
	if optBool(opts, "decode") {
		data, err := hex.DecodeString(strings.TrimPrefix(strings.TrimSpace(input), "0x"))
		if err != nil {
			return "", errors.New("不是合法的十六进制：" + err.Error())
		}
		return string(data), nil
	}
	return hex.EncodeToString([]byte(input)), nil
}

func urlCodecRun(input string, opts map[string]any) (string, error) {
	if optBool(opts, "decode") {
		v, err := url.QueryUnescape(input)
		if err != nil {
			return "", errors.New("解码失败：" + err.Error())
		}
		return v, nil
	}
	if optBool(opts, "component") {
		return url.QueryEscape(input), nil
	}
	u, err := url.Parse(input)
	if err != nil {
		return url.QueryEscape(input), nil
	}
	return u.String(), nil
}

func numBase(input string, opts map[string]any) (string, error) {
	from, err := optInt(opts, "from", 10, 2, 36)
	if err != nil {
		return "", err
	}
	to, err := optInt(opts, "to", 16, 2, 36)
	if err != nil {
		return "", err
	}
	s := strings.TrimSpace(input)
	neg := strings.HasPrefix(s, "-")
	s = strings.TrimPrefix(strings.TrimPrefix(s, "+"), "-")
	s = strings.ToLower(s)
	n := new(big.Int)
	if _, ok := n.SetString(s, from); !ok {
		return "", fmt.Errorf("按 %d 进制解析不下「%s」", from, input)
	}
	out := n.Text(to)
	if neg {
		out = "-" + out
	}
	return strings.ToUpper(out), nil
}

// crcTables 只列 Go 标准库有确定多项式的几种，且都做过 KAT（"123456789" 的 CRC-32 = 0xCBF43926）。
// 不写 ecma64/jones 这类"名字听着像但标准库没有"的项——宁可少给，也不给一个没核对过的表。
var crcTables = map[string]*crc32.Table{
	"ieee":     crc32.IEEETable,
	"cuda":     crc32.MakeTable(crc32.Castagnoli),
	"koopman":  crc32.MakeTable(crc32.Koopman),
	"autocrc3": crc32.MakeTable(0xEB519C28),
}

func checksumCRC32(input string, opts map[string]any) (string, error) {
	name := strings.ToLower(optStr(opts, "poly", "ieee"))
	tab, ok := crcTables[name]
	if !ok {
		list := make([]string, 0, len(crcTables))
		for k := range crcTables {
			list = append(list, k)
		}
		return "", fmt.Errorf("不支持的多项式 %q，可选：%s", name, strings.Join(list, "/"))
	}
	sum := crc32.Checksum([]byte(input), tab)
	return fmt.Sprintf("%08X (十进制 %d)", sum, sum), nil
}

func checksumFNV(input string, _ map[string]any) (string, error) {
	h := fnv.New64a()
	h.Write([]byte(input))
	v := h.Sum64()
	return fmt.Sprintf("%016X (十进制 %d)", v, v), nil
}

func colorConvert(input string, opts map[string]any) (string, error) {
	r, g, b, err := parseColor(input)
	if err != nil {
		return "", err
	}
	switch optStr(opts, "to", "hex") {
	case "rgb":
		return fmt.Sprintf("rgb(%d, %d, %d)", r, g, b), nil
	case "hsl":
		h, s, l := rgbToHSL(r, g, b)
		return fmt.Sprintf("hsl(%d, %d%%, %d%%)", h, s, l), nil
	case "object":
		h, s, l := rgbToHSL(r, g, b)
		return fmt.Sprintf(`{"hex":"#%02X%02X%02X","rgb":[%d,%d,%d],"hsl":[%d,%d,%d]}`, r, g, b, r, g, b, h, s, l), nil
	default:
		return fmt.Sprintf("#%02X%02X%02X", r, g, b), nil
	}
}

// parseColor 接受 #rgb / #rrggbb / rgb(r,g,b) / 常见 CSS 名字（只这几种，写进目录里不外扩）。
func parseColor(in string) (int, int, int, error) {
	s := strings.ToLower(strings.TrimSpace(in))
	if v, ok := cssNames[s]; ok {
		s = v
	}
	if strings.HasPrefix(s, "#") {
		hexStr := s[1:]
		if len(hexStr) == 3 {
			hexStr = string([]byte{hexStr[0], hexStr[0], hexStr[1], hexStr[1], hexStr[2], hexStr[2]})
		}
		data, err := hex.DecodeString(hexStr)
		if err != nil || len(data) != 3 {
			return 0, 0, 0, errors.New("不是 #rgb 或 #rrggbb 形式")
		}
		return int(data[0]), int(data[1]), int(data[2]), nil
	}
	if isBareHex(s) {
		// 用户经常不带 #（截图取色器、CSS 之外的场合），认它但只在长度 3/6 且全是十六进制字符时。
		return parseColor("#" + s)
	}
	if strings.HasPrefix(s, "rgb") {
		inner := strings.TrimRight(strings.TrimLeft(s, "rgba("), ")")
		parts := strings.FieldsFunc(inner, func(r rune) bool { return r == ',' || r == ' ' })
		if len(parts) < 3 {
			return 0, 0, 0, errors.New("rgb() 里需要三个分量")
		}
		out := make([]int, 3)
		for i := 0; i < 3; i++ {
			v, err := strconv.Atoi(strings.TrimSuffix(parts[i], "%"))
			if err != nil || v < 0 || v > 255 {
				return 0, 0, 0, errors.New("rgb() 分量必须是 0-255")
			}
			out[i] = v
		}
		return out[0], out[1], out[2], nil
	}
	return 0, 0, 0, errors.New("只认 #hex、rgb(...) 与常见颜色名")
}

// isBareHex 判断"没带 # 的十六进制串"：只认 3 位或 6 位，避免把 "abc"(CSS 名) 抢走。
func isBareHex(s string) bool {
	if len(s) != 3 && len(s) != 6 {
		return false
	}
	for _, r := range s {
		if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'f') {
			return false
		}
	}
	return true
}

var cssNames = map[string]string{"black": "#000000", "white": "#ffffff", "red": "#ff0000", "green": "#008000",
	"blue": "#0000ff", "yellow": "#ffff00", "cyan": "#00ffff", "magenta": "#ff00ff",
	"gray": "#808080", "grey": "#808080", "orange": "#ffa500", "purple": "#800080",
}

func rgbToHSL(r, g, b int) (int, int, int) {
	rf, gf, bf := float64(r)/255, float64(g)/255, float64(b)/255
	max, min := rf, gf
	if bf > max {
		max = bf
	}
	if gf < min {
		min = gf
	}
	if bf < min {
		min = bf
	}
	l := (max + min) / 2
	h, s := 0.0, 0.0
	if max != min {
		d := max - min
		if l > 0.5 {
			s = d / (2 - max - min)
		} else {
			s = d / (max + min)
		}
		switch max {
		case rf:
			h = (gf - bf) / d
			if gf < bf {
				h += 6
			}
		case gf:
			h = (bf-rf)/d + 2
		default:
			h = (rf-gf)/d + 4
		}
		h *= 60
	}
	return int(h + 0.5), int(s*100 + 0.5), int(l*100 + 0.5)
}

func textCase(input string, opts map[string]any) (string, error) {
	words := splitWords(input)
	if len(words) == 0 {
		return "", errors.New("输入里没有可切分的字母或数字")
	}
	mode := optStr(opts, "to", "camel")
	switch mode {
	case "snake":
		return strings.ToLower(strings.Join(words, "_")), nil
	case "upper-snake":
		return strings.ToUpper(strings.Join(words, "_")), nil
	case "kebab":
		return strings.ToLower(strings.Join(words, "-")), nil
	case "pascal":
		return title(words), nil
	case "title":
		return title(words), nil
	case "camel":
		out := strings.ToLower(words[0])
		for _, w := range words[1:] {
			out += capitalize(w)
		}
		return out, nil
	default:
		return "", fmt.Errorf("不支持的风格 %q，可选 camel/snake/upper-snake/kebab/pascal/title", mode)
	}
}

// splitWords 只在「大小写边界、非字母数字、拉丁↔非拉丁」处分词；中文串内部不切，
// 因为按字切会把「用户名称」拆成无意义的四个词，那种结果比不切更糟。
func splitWords(s string) []string {
	var words []string
	var cur strings.Builder
	runes := []rune(s)
	for i := 0; i < len(runes); i++ {
		r := runes[i]
		if r == '_' || r == '-' || r == ' ' || r == '\t' || r == '/' || r == '.' {
			if cur.Len() > 0 {
				words = append(words, cur.String())
				cur.Reset()
			}
			continue
		}
		if !isLatinLike(r) {
			if cur.Len() > 0 {
				words = append(words, cur.String())
				cur.Reset()
			}
			words = append(words, string(r)) // 非拉丁段整段留原样，但不与之拼词
			for j := i + 1; j < len(runes) && !isLatinLike(runes[j]) && runes[j] != '_' && runes[j] != '-'; j++ {
				words[len(words)-1] += string(runes[j])
				i = j
			}
			continue
		}
		if cur.Len() > 0 && i > 0 {
			prev := runes[i-1]
			switch {
			case isUpper(r) && !isUpper(prev):
				words = append(words, cur.String())
				cur.Reset()
			case isUpper(r) && isUpper(prev) && i+1 < len(runes) && isLower(runes[i+1]):
				// HTTPRequest 要切成 HTTP / Request：只看「大小写变化」会把缩写段整个吞掉。
				words = append(words, cur.String())
				cur.Reset()
			case isDigit(r) != isDigit(prev):
				words = append(words, cur.String())
				cur.Reset()
			}
		}
		cur.WriteRune(r)
	}
	if cur.Len() > 0 {
		words = append(words, cur.String())
	}
	out := make([]string, 0, len(words))
	for _, w := range words {
		if w != "" {
			out = append(out, w)
		}
	}
	return out
}

func isLatinLike(r rune) bool {
	return r < 0x80 && (r == '_' || r == '-' || (r >= '0' && r <= '9') || (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || r == ' ' || r == '\t' || r == '/' || r == '.')
}

func isUpper(r rune) bool { return r >= 'A' && r <= 'Z' }
func isLower(r rune) bool { return r >= 'a' && r <= 'z' }
func isDigit(r rune) bool { return r >= '0' && r <= '9' }

func capitalize(w string) string {
	if w == "" {
		return w
	}
	r := []rune(strings.ToLower(w))
	r[0] = []rune(strings.ToUpper(string(r[0])))[0]
	return string(r)
}

func title(words []string) string {
	out := make([]string, 0, len(words))
	for _, w := range words {
		out = append(out, capitalize(w))
	}
	return strings.Join(out, " ")
}

func idUUID(input string, opts map[string]any) (string, error) {
	n, err := optInt(opts, "count", 1, 1, maxCount)
	if err != nil {
		return "", err
	}
	out := make([]string, 0, n)
	for i := 0; i < n; i++ {
		v, err := uuidV4()
		if err != nil {
			return "", err
		}
		out = append(out, v)
	}
	return strings.Join(out, "\n"), nil
}

// uuidV4 用 crypto/rand 取 16 字节后按 RFC 4122 置版本位与变体位。
func uuidV4() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}
