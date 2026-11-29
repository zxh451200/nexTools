package portalnet

import (
	"context"
	"errors"
	"fmt"
	"net"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
)

// dns.go 只做「查记录」这一件事：解析走 net.Resolver，超时 5 秒，每种类型最多回 50 条，
// 查询的主机名必须过 ValidateHost（挡住裸名、.local/.internal 这类内网服务发现）。

var dnsTypes = []string{"A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA"}

const dnsPerType = 50

type dnsAnswer struct {
	Type    string   `json:"type"`
	Records []string `json:"records"`
	Error   string   `json:"error,omitempty"`
}

// LookupDNS 并行查所选类型。响应形状与前端 tools-x/srvnet.js 顶部的契约一致：
// records{类型:值} / errors{类型:中文原因} / ms；一种失败不影响其它种。
func (h *Handler) LookupDNS(c *gin.Context) {
	if !Enabled() {
		response.Fail(c, response.BadRequest("portal.net_disabled"))
		return
	}
	host, err := ValidateHost(c.Query("host"))
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	want := parseTypes(c.Query("types"))

	ctx, cancel := context.WithTimeout(c.Request.Context(), 8*time.Second)
	defer cancel()

	start := time.Now()
	var mu sync.Mutex
	records := map[string][]string{}
	errs := map[string]string{}
	var wg sync.WaitGroup
	for _, typ := range want {
		wg.Add(1)
		go func(typ string) {
			defer wg.Done()
			got, err := lookupOne(ctx, typ, host)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				errs[typ] = dnsErrorText(err, host, typ)
				return
			}
			records[typ] = got
		}(typ)
	}
	wg.Wait()

	// 没出结果的类型也要出现在 records 里（空数组），
	// 否则前端分不清「确实没有这类记录」和「后端漏查了这一项」。
	for _, typ := range want {
		if _, ok := records[typ]; !ok {
			if _, hasErr := errs[typ]; !hasErr {
				records[typ] = []string{}
			}
		}
	}
	response.OK(c, gin.H{
		"host":     host,
		"records":  records,
		"errors":   errs,
		"ms":       time.Since(start).Milliseconds(),
		"types":    want,
		"resolver": "系统解析器（不是权威 DNS，可能返回就近节点）",
	})
}

func parseTypes(q string) []string {
	var want []string
	seen := map[string]bool{}
	for _, t := range strings.Split(strings.ToUpper(q), ",") {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		if !validType(t) {
			continue
		}
		seen[t] = true
		want = append(want, t)
	}
	if len(want) == 0 {
		return []string{"A", "AAAA", "CNAME", "MX", "NS", "TXT"}
	}
	return want
}

func validType(t string) bool {
	for _, k := range dnsTypes {
		if k == t {
			return true
		}
	}
	return false
}

func lookupOne(ctx context.Context, typ, host string) ([]string, error) {
	r := net.DefaultResolver
	switch typ {
	case "A":
		ips, err := r.LookupIPAddr(ctx, host)
		if err != nil {
			return nil, err
		}
		out := make([]string, 0, len(ips))
		for _, ip := range ips {
			if v4 := ip.IP.To4(); v4 != nil {
				out = appendLimit(out, v4.String())
			}
		}
		return out, nil
	case "AAAA":
		ips, err := r.LookupIPAddr(ctx, host)
		if err != nil {
			return nil, err
		}
		out := make([]string, 0, len(ips))
		for _, ip := range ips {
			if ip.IP.To4() == nil && ip.IP.To16() != nil && !ip.IP.IsUnspecified() {
				out = appendLimit(out, ip.IP.String())
			}
		}
		return out, nil
	case "CNAME":
		// Go 的标准库 Resolver 会把 CNAME 一路跟到最终规范名，中间别名拿不到；
		// 与其给一个误导性的结果，不如如实说明边界。
		cname, err := r.LookupCNAME(ctx, host)
		if err != nil {
			return nil, err
		}
		return nil, fmt.Errorf("只能取到最终规范名 %s，完整别名链需要直接解析 DNS 报文（当前未实现）", strings.TrimSuffix(cname, "."))
	case "MX":
		mxs, err := r.LookupMX(ctx, host)
		if err != nil {
			return nil, err
		}
		sort.SliceStable(mxs, func(i, j int) bool { return mxs[i].Pref < mxs[j].Pref })
		out := make([]string, 0, len(mxs))
		for _, m := range mxs {
			mh := strings.TrimSuffix(m.Host, ".")
			if mh == "" || mh == "." {
				// 「优先级 + 空主机名」是 RFC 7505 的 null MX：这个域声明自己不收邮件。
				out = appendLimit(out, fmt.Sprintf("%d .（null MX：该域声明不接受邮件）", m.Pref))
				continue
			}
			out = appendLimit(out, fmt.Sprintf("%d %s", m.Pref, mh))
		}
		return out, nil
	case "NS":
		nss, err := r.LookupNS(ctx, host)
		if err != nil {
			return nil, err
		}
		out := make([]string, 0, len(nss))
		for _, ns := range nss {
			out = appendLimit(out, strings.TrimSuffix(ns.Host, "."))
		}
		return out, nil
	case "TXT":
		txts, err := r.LookupTXT(ctx, host)
		if err != nil {
			return nil, err
		}
		out := make([]string, 0, len(txts))
		for _, t := range txts {
			out = appendLimit(out, t)
		}
		return out, nil
	case "SOA", "CAA":
		return nil, fmt.Errorf("%s 记录需要直接解析 DNS 报文，标准库的 Resolver 不返回这类记录（当前只支持 A/AAAA/MX/NS/TXT）", typ)
	}
	return nil, fmt.Errorf("不支持的记录类型 %s", typ)
}

func appendLimit(out []string, v string) []string {
	if len(out) >= dnsPerType {
		return out
	}
	return append(out, v)
}

// dnsErrorText 把 Go 的 DNS 错误翻成可行动的中文，并区分「没有这类记录」和「域名不存在」。
func dnsErrorText(err error, host, typ string) string {
	var notFound *net.DNSError
	if errors.As(err, &notFound) {
		if notFound.IsNotFound {
			return fmt.Sprintf("%s 没有 %s 记录", host, typ)
		}
		if notFound.IsTimeout {
			return "解析超时：本机 DNS 或服务端网络不通，请稍后重试"
		}
		if notFound.IsTemporary {
			return "解析暂时失败：" + notFound.Err
		}
		return notFound.Err + "（" + notFound.Name + "）"
	}
	return err.Error()
}
