package main

import (
	"strings"
	"testing"
	"time"
)

func TestOpenWrtUpdatePolicy(t *testing.T) {
	now := time.Date(2026, 11, 19, 12, 0, 0, 0, time.UTC)
	p := updatePolicy{Mode: "auto", Start: 23, End: 5, Defer: 7}
	for _, example := range []struct {
		mode       string
		security   bool
		hour, days int
		busy       bool
		want       string
	}{
		{"notify", true, 3, 9, false, "available"},
		{"security", false, 3, 9, false, "ordinary_update"},
		{"security", true, 14, 0, true, "installing"},
		{"auto", false, 5, 0, false, "waiting_window"},
		{"auto", false, 23, 0, true, "waiting_idle"},
		{"auto", false, 4, 0, false, "installing"},
		{"auto", false, 12, 7, true, "installing"},
	} {
		p.Mode = example.mode
		if got := updateDecision(p, example.security, now, now.Add(-time.Duration(example.days)*24*time.Hour),
			example.hour, example.busy); got != example.want {
			t.Errorf("%+v produced %q", example, got)
		}
	}
}

func TestOpenWrtUpdateFeedParser(t *testing.T) {
	entry := "Package: calabi\nVersion: 2.9.0-1\nArchitecture: x86_64\nFilename: calabi_2.9.0-1_x86_64.ipk\n" +
		"SHA256sum: " + strings.Repeat("f", 64) + "\nSecurity-Update: yes"
	packages, err := parseUpdateFeed(strings.NewReader("Package: unrelated\nVersion: 999\n\n" + entry))
	if err != nil || len(packages) != 1 || !packages[0].security || packages[0].version != "2.9.0-1" {
		t.Fatalf("packages = %+v, err = %v", packages, err)
	}
	if _, err := parseUpdateFeed(strings.NewReader(strings.Replace(entry, "calabi_2.", "../calabi_2.", 1))); err == nil {
		t.Fatal("accepted a non-basename package")
	}
}

func TestPackageManagerSelection(t *testing.T) {
	for _, tc := range []struct {
		marker, series, kind string
		valid                bool
	}{
		{"", "", "opkg", true}, {"opkg", "24.10", "opkg", true},
		{"apk", "25.12", "apk", true}, {"apk", "24.10", "", false},
		{"opkg", "25.12", "", false}, {"other", "", "", false},
	} {
		pm, err := selectPackageManager(tc.marker, tc.series, func(string) bool { return true })
		if (err == nil) != tc.valid || pm.kind != tc.kind {
			t.Errorf("%+v: %+v, %v", tc, pm, err)
		}
	}
	if _, err := selectPackageManager("apk", "25.12", func(string) bool { return false }); err == nil {
		t.Fatal("accepted missing native manager")
	}
}

func TestSeriesSpecificFeeds(t *testing.T) {
	entry := "Package: calabi\nVersion: 2.12.0-r2\nArchitecture: x86_64\nFilename: calabi-2.12.0-r2.apk\nSHA256sum: " + strings.Repeat("a", 64) + "\nOpenWrt-Series: 25.12\n"
	apk := packageManager{kind: "apk", series: "25.12"}
	if p, err := parseUpdateFeedFor(strings.NewReader(entry), apk); err != nil || len(p) != 1 {
		t.Fatalf("valid APK feed: %+v %v", p, err)
	}
	for _, bad := range []string{
		strings.Replace(entry, "25.12", "24.10", 1),
		strings.Replace(entry, "OpenWrt-Series: 25.12", "", 1),
		strings.Replace(entry, "calabi-2.12.0-r2.apk", "../calabi-2.12.0-r2.apk", 1),
		strings.Replace(entry, "calabi-2.12.0-r2.apk", "calabi-2.12.0-r1.apk", 1),
	} {
		if _, err := parseUpdateFeedFor(strings.NewReader(bad), apk); err == nil {
			t.Fatalf("accepted invalid feed %q", bad)
		}
	}
	if _, err := parseUpdateFeedFor(strings.NewReader(entry), packageManager{kind: "opkg", series: "24.10"}); err == nil {
		t.Fatal("accepted APK feed on opkg")
	}
}

func TestAPKTransactionScope(t *testing.T) {
	allowed := map[string]bool{"calabi": true}
	if err := validateAPKPreview("(1/1) Upgrading calabi (2.12.0-r1 -> 2.12.0-r2)\nOK: 40 MiB", allowed); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", "(1/1) Installing calabi (2.12.0-r2)", "(1/1) Purging calabi (2.12.0-r1)", "(1/1) Upgrading busybox (1 -> 2)", "(1/2) Upgrading calabi (1 -> 2)\n(2/2) Upgrading calabi (1 -> 2)"} {
		if err := validateAPKPreview(bad, allowed); err == nil {
			t.Fatalf("accepted %q", bad)
		}
	}
}

func TestAPKInstalledVersions(t *testing.T) {
	versions, err := parseAPKVersions([]byte(`[{"name":"busybox","version":"1.37.0-r6"},{"name":"calabi","version":"2.12.0-r1"},{"name":"luci-app-calabi","version":"0.1.0-r34"}]`))
	if err != nil || len(versions) != 2 || versions["calabi"] != "2.12.0-r1" {
		t.Fatalf("%+v %v", versions, err)
	}
	for _, bad := range []string{`{}`, `[{"name":"calabi","version":"bad version"}]`, `[{"name":"calabi","version":"1"},{"name":"calabi","version":"2"}]`} {
		if _, err := parseAPKVersions([]byte(bad)); err == nil {
			t.Fatalf("accepted %s", bad)
		}
	}
}
