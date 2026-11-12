// Chess Coach for Mac: a native window around the Chess Coach pages.
//
// Based on Chess Coach's Mac app (same window, start screen and menus).
// app/server.py serves the pages on 127.0.0.1:8772 and this app shows them in a
// web view. On launch it starts the server (unless one is already running, e.g.
// from Terminal) and stops it on quit. Built by desktop/build.sh; no Xcode needed.
//
// Where the code is: the "ChessCoachCodeDir" Info.plist key, else ../../app
// from the app (desktop/build/Chess Coach.app), else an "app" folder next to it.
import AppKit
import WebKit
import AVFoundation

// CHESS_COACH_PORT (passed on to the engine) runs a second copy beside the
// usual one, e.g. to try things with CHESS_COACH_DATA set elsewhere.
let port = Int(ProcessInfo.processInfo.environment["CHESS_COACH_PORT"] ?? "") ?? 8772
let home = URL(string: "http://127.0.0.1:\(port)/")!

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var loading: NSView!          // the start-up screen: icon, name, spinner, status
    var spinner: ShapeLoader!
    var status: NSTextField!
    var server: Process?          // the server this app started (nil if it was already running)
    var quitting = false
    var builtAt: Date?            // when this copy of the app was built (see watchForRebuild)
    var rebuilt = false
    var titleWatch: NSKeyValueObservation?   // the page's title ("Play · Chess Coach") → the window's

    // MARK: launch and quit

    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenus()
        buildWindow()
        watchForRebuild()
        if serverAnswers() {
            show()
        } else {
            startServer()
            // The first start after installing (or after a restart of the Mac) is slower.
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) {
                if self.web.isHidden && self.server != nil && self.status.stringValue == "Starting Chess Coach…" {
                    self.status.stringValue = "Getting things ready. The first start can take up to a minute."
                }
            }
            waitForServer(seconds: 90) { ok in
                if ok { self.show(); return }
                // Slow first start (e.g. a macOS permission prompt waiting for an
                // answer): say so, and keep checking until it's up.
                self.status.stringValue = "Still starting… If macOS asked to let Chess Coach use a folder, click Allow. (Log: Help › Show Engine Log)"
                self.waitForServer(seconds: .infinity) { _ in self.show() }
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ note: Notification) {
        quitting = true
        if let p = server, p.isRunning {
            p.terminate()          // the server re-execs itself in place, so this pid stays right
            p.waitUntilExit()
        }
    }

    // MARK: the server

    /// The engine built into the app, if this is the self-contained build.
    var bundled: URL? {
        let e = Bundle.main.resourceURL!.appendingPathComponent("engine")
        return FileManager.default.fileExists(atPath: e.appendingPathComponent("server.py").path) ? e : nil
    }

    var python: String {
        bundled != nil ? Bundle.main.resourceURL!.appendingPathComponent("python/bin/python3").path : "/usr/bin/python3"
    }

    var codeDir: URL {
        if let e = bundled { return e }
        if let s = Bundle.main.object(forInfoDictionaryKey: "ChessCoachCodeDir") as? String, !s.isEmpty {
            return URL(fileURLWithPath: (s as NSString).expandingTildeInPath)
        }
        let dir = Bundle.main.bundleURL.deletingLastPathComponent()
        let repoRoot = dir.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("app")
        if FileManager.default.fileExists(atPath: repoRoot.appendingPathComponent("server.py").path) {
            return repoRoot
        }
        return dir.appendingPathComponent("app")
    }

    var logURL: URL {
        let dir = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Logs/Chess Coach")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        // A second copy on another port keeps its own log (each start begins a fresh one).
        return dir.appendingPathComponent(port == 8772 ? "server.log" : "server-\(port).log")
    }

    func serverAnswers() -> Bool {
        var req = URLRequest(url: home.appendingPathComponent("api/version"))
        req.timeoutInterval = 1
        let done = DispatchSemaphore(value: 0)
        var ok = false
        URLSession.shared.dataTask(with: req) { _, resp, _ in
            ok = (resp as? HTTPURLResponse)?.statusCode == 200
            done.signal()
        }.resume()
        _ = done.wait(timeout: .now() + 2)
        return ok
    }

    func startServer() {
        let script = codeDir.appendingPathComponent("server.py")
        guard FileManager.default.fileExists(atPath: script.path) else {
            fail("Can't find Chess Coach's engine at \(script.path).")
            return
        }
        FileManager.default.createFile(atPath: logURL.path, contents: nil)
        let log = try? FileHandle(forWritingTo: logURL)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/nice")   // gentle on an 8 GB Mac
        p.arguments = ["-n", "5", python, script.path]
        p.currentDirectoryURL = codeDir
        if bundled != nil {
            // Its own Python only: nothing from the Mac's Python, and no files
            // written inside the (signed) app.
            var env = ProcessInfo.processInfo.environment
            env["PYTHONNOUSERSITE"] = "1"
            env["PYTHONDONTWRITEBYTECODE"] = "1"
            env.removeValue(forKey: "PYTHONPATH")
            p.environment = env
        }
        p.standardOutput = log
        p.standardError = log
        p.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { self?.serverStopped() }
        }
        do {
            try p.run()
            server = p
        } catch {
            fail("Couldn't start Chess Coach's engine: \(error.localizedDescription)")
        }
    }

    /// The server process ended while the app is open: start it again.
    func serverStopped() {
        guard !quitting else { return }
        server = nil
        if serverAnswers() { return }       // someone else is serving; fine
        setLoading("Restarting Chess Coach…")
        startServer()
        waitForServer(seconds: 60) { ok in
            if ok { self.web.reload() } else { self.fail("Chess Coach's engine stopped. See the log: \(self.logURL.path)") }
        }
    }

    func waitForServer(seconds: Double, then: @escaping (Bool) -> Void) {
        let start = Date()
        func poll() {
            DispatchQueue.global().async {
                let ok = self.serverAnswers()
                DispatchQueue.main.async {
                    if ok { then(true) }
                    else if Date().timeIntervalSince(start) > seconds { then(false) }
                    else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3, execute: poll) }
                }
            }
        }
        poll()
    }

    // MARK: window

    func buildWindow() {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 920),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Chess Coach"
        window.minSize = NSSize(width: 900, height: 600)
        window.center()
        window.setFrameAutosaveName("ChessCoachMain")
        window.backgroundColor = Palette.background
        applyTheme(UserDefaults.standard.string(forKey: "theme") ?? "light")

        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "theme")   // the page's Appearance choice
        config.userContentController.add(self, name: "restart") // the page's Restart button (after a rebuild)
        for name in ["speak", "stopSpeaking", "voices"] { config.userContentController.add(self, name: name) }   // read-aloud (speech.js)
        speech.delegate = self
        config.mediaTypesRequiringUserActionForPlayback = []   // Read aloud's Kokoro audio can play on its own (Auto-read)
        config.websiteDataStore = .default()          // remembers the open client, photo and tab
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        web = WKWebView(frame: window.contentView!.bounds, configuration: config)
        web.autoresizingMask = [.width, .height]
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isHidden = true
        web.setValue(false, forKey: "drawsBackground")
        titleWatch = web.observe(\.title, options: [.new]) { [weak self] w, _ in
            guard let t = w.title, !t.isEmpty else { return }
            self?.window.title = t
        }

        loading = buildLoading(in: window.contentView!.bounds)

        window.contentView!.addSubview(web)
        window.contentView!.addSubview(loading)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        spinner.start()   // once it's in a window on screen
    }

    /// The start-up screen, centred in the window: the app's icon and name, a
    /// spinner and a line saying what's happening.
    func buildLoading(in bounds: NSRect) -> NSView {
        let v = Backdrop(frame: bounds)
        v.autoresizingMask = [.width, .height]
        v.wantsLayer = true

        let icon = NSImageView(image: NSApp.applicationIconImage)
        icon.imageScaling = .scaleProportionallyUpOrDown
        icon.widthAnchor.constraint(equalToConstant: 112).isActive = true
        icon.heightAnchor.constraint(equalToConstant: 112).isActive = true

        let name = NSTextField(labelWithString: "Chess Coach")
        name.font = .systemFont(ofSize: 26, weight: .semibold)
        name.textColor = Palette.text

        spinner = ShapeLoader(frame: NSRect(x: 0, y: 0, width: 48, height: 48))
        spinner.translatesAutoresizingMaskIntoConstraints = false
        spinner.widthAnchor.constraint(equalToConstant: 48).isActive = true
        spinner.heightAnchor.constraint(equalToConstant: 48).isActive = true

        status = NSTextField(wrappingLabelWithString: "Starting Chess Coach…")
        status.font = .systemFont(ofSize: 13)
        status.textColor = Palette.secondaryText
        status.alignment = .center
        status.preferredMaxLayoutWidth = 420
        status.isSelectable = true            // so a path in an error can be copied

        let stack = NSStackView(views: [icon, name, spinner, status])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 14
        stack.setCustomSpacing(4, after: icon)
        stack.setCustomSpacing(22, after: name)
        stack.translatesAutoresizingMaskIntoConstraints = false
        v.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: v.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: v.centerYAnchor, constant: -30),
            stack.widthAnchor.constraint(lessThanOrEqualToConstant: 440),
        ])
        return v
    }

    /// Show the start-up screen (over the editor, if it was open) with a message.
    func setLoading(_ message: String, busy: Bool = true) {
        status.stringValue = message
        busy ? spinner.start() : spinner.stop()
        loading.alphaValue = 1
        loading.isHidden = false
    }

    func show() {
        status.stringValue = "Setting up the board…"
        web.load(URLRequest(url: home))
    }

    func fail(_ message: String) {
        setLoading(message, busy: false)
        web.isHidden = true
    }

    // MARK: appearance

    /// The page's Appearance button (Light, Dark, Match Mac): remembered, so
    /// the next launch's start screen and title bar are right from the start.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "restart" { restart(); return }
        if message.name == "speak" { speak(message.body as? [String: Any] ?? [:]); return }
        if message.name == "stopSpeaking" { speech.stopSpeaking(at: .immediate); return }
        if message.name == "voices" { sendVoices(); return }
        guard message.name == "theme", let theme = message.body as? String else { return }
        UserDefaults.standard.set(theme, forKey: "theme")
        applyTheme(theme)
    }

    // MARK: read-aloud
    //
    // The coach's explanations, spoken with the Mac's own voices (free and
    // offline). Premium and Enhanced voices sound best; they're downloaded in
    // System Settings › Accessibility › Spoken Content. The page (speech.js)
    // sends {text, voice, rate}; when speaking ends it hears window.cc.spoke().

    let speech = AVSpeechSynthesizer()

    func speak(_ body: [String: Any]) {
        guard let text = body["text"] as? String, !text.isEmpty else { return }
        speech.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: text)
        if let id = body["voice"] as? String, !id.isEmpty, let v = AVSpeechSynthesisVoice(identifier: id) { u.voice = v }
        else { u.voice = bestVoices().first }
        let rate = (body["rate"] as? Double) ?? 1.0
        u.rate = Float(min(max(Double(AVSpeechUtteranceDefaultSpeechRate) * rate, Double(AVSpeechUtteranceMinimumSpeechRate)), Double(AVSpeechUtteranceMaximumSpeechRate)))
        speech.speak(u)
    }

    /// English voices, best first (Premium, then Enhanced, then the rest), without the novelty ones.
    func bestVoices() -> [AVSpeechSynthesisVoice] {
        // Among voices of the same quality, the natural-sounding ones first.
        let liked = ["Ava", "Zoe", "Evan", "Nathan", "Samantha", "Alex", "Daniel", "Karen", "Moira", "Serena", "Tom", "Allison"]
        let rank: (AVSpeechSynthesisVoice) -> Int = { v in (v.quality == .premium ? 0 : v.quality == .enhanced ? 100 : 200) + (liked.firstIndex { v.name.hasPrefix($0) } ?? 50) }
        return AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("en") && !$0.voiceTraits.contains(.isNoveltyVoice) }
            .sorted { (rank($0), $0.language == "en-US" ? 0 : 1, $0.name) < (rank($1), $1.language == "en-US" ? 0 : 1, $1.name) }
    }

    func sendVoices() {
        let list = bestVoices().map { v -> [String: String] in
            ["id": v.identifier, "name": v.name, "lang": v.language,
             "quality": v.quality == .premium ? "premium" : v.quality == .enhanced ? "enhanced" : "standard"]
        }
        guard let data = try? JSONSerialization.data(withJSONObject: list), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.cc && window.cc.voices && window.cc.voices(\(json))")
    }

    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { web.evaluateJavaScript("window.cc && window.cc.spoke && window.cc.spoke()") }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { web.evaluateJavaScript("window.cc && window.cc.spoke && window.cc.spoke()") }

    // MARK: updates

    // The page and engine update themselves (watch_code() in server.py); only this
    // app itself needs a restart, after desktop/build.sh rebuilds it. The build
    // signs the app last, so the signature's date is when it was built: when it
    // moves on, the page offers a Restart button (window.appRebuilt in app.js).
    func signedAt() -> Date? {
        let f = Bundle.main.bundleURL.appendingPathComponent("Contents/_CodeSignature/CodeResources").path
        return (try? FileManager.default.attributesOfItem(atPath: f))?[.modificationDate] as? Date
    }

    func watchForRebuild() {
        builtAt = signedAt()
        Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { _ in
            guard !self.rebuilt, let was = self.builtAt, let now = self.signedAt(), now > was else { return }
            self.rebuilt = true
            self.offerRestart()
        }
    }

    func offerRestart() {
        guard rebuilt else { return }
        web.evaluateJavaScript("window.appRebuilt && window.appRebuilt()")
    }

    /// Quit, then open the app again once this copy has gone (the new build).
    @objc func restart() {
        let me = ProcessInfo.processInfo.processIdentifier
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "while kill -0 \(me) 2>/dev/null; do sleep 0.2; done; open \"$0\"", Bundle.main.bundleURL.path]
        try? p.run()
        NSApp.terminate(nil)
    }

    func applyTheme(_ theme: String) {
        window.appearance = theme == "dark" ? NSAppearance(named: .darkAqua)
            : theme == "auto" ? nil : NSAppearance(named: .aqua)   // nil: follow the Mac
    }

    // MARK: web view

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.isHidden = false
        offerRestart()   // again after a reload, if the app was rebuilt
        guard !loading.isHidden else { return }
        // Fade the start-up screen out over the editor.
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.25
            loading.animator().alphaValue = 0
        }, completionHandler: {
            self.loading.isHidden = true
            self.spinner.stop()
        })
    }

    /// Links away from the editor open in the normal browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, url.host != "127.0.0.1", url.scheme != "about", url.scheme != "blob", url.scheme != "data" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith config: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    /// A file picker, if a page ever asks for one.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
                panel.beginSheetModal(for: window) { r in completionHandler(r == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: "Cancel")
        a.beginSheetModal(for: window) { r in completionHandler(r == .alertFirstButtonReturn) }
    }

    /// If the page's process dies (rare), bring it back.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: menus

    @objc func reloadPage() {
        if web.url == nil { if serverAnswers() { show() } } else { web.reload() }
    }
    @objc func openLog() { NSWorkspace.shared.open(logURL) }

    // Game and Go menus: passed to the page (window.cc.command in app.js).
    func page(_ command: String) { web.evaluateJavaScript("window.cc && window.cc.command('\(command)')") }
    @objc func newGame() { page("new") }
    @objc func hint() { page("hint") }
    @objc func takeBack() { page("takeback") }
    @objc func flipBoard() { page("flip") }
    @objc func resign() { page("resign") }
    @objc func goToday() { page("today") }
    @objc func goPlay() { page("play") }
    @objc func goLearn() { page("learn") }   // Puzzles or Openings, whichever was open last
    @objc func goPuzzles() { page("puzzles") }
    @objc func goOpenings() { page("openings") }
    @objc func goSettings() { page("settings") }
    @objc func openNotices() {
        // The shareable build has every notice with its licence (NOTICES.txt); the developer build, Stockfish's.
        let url = Bundle.main.url(forResource: "NOTICES", withExtension: "txt")
            ?? Bundle.main.url(forResource: "STOCKFISH-COPYING", withExtension: "txt")
        if let url { NSWorkspace.shared.open(url) }
    }

    func buildMenus() {
        let main = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) {
            let m = NSMenu(title: title)
            items.forEach { m.addItem($0) }
            let top = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            top.submenu = m
            main.addItem(top)
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            return i
        }
        menu("Chess Coach", [
            item("About Chess Coach", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Settings…", #selector(goSettings), ","),
            .separator(),
            item("Hide Chess Coach", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            item("Restart Chess Coach", #selector(restart)),
            item("Quit Chess Coach", #selector(NSApplication.terminate(_:)), "q"),
        ])
        menu("File", [
            item("Close Window", #selector(NSWindow.performClose(_:)), "w"),
        ])
        // No Undo/Redo here: the editor has its own (Cmd-Z), which a menu item would take over.
        menu("Edit", [
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        menu("Game", [
            item("New Game", #selector(newGame), "n"),
            .separator(),
            item("Hint", #selector(hint), "i"),
            item("Take Back", #selector(takeBack), "z"),
            item("Flip Board", #selector(flipBoard), "f"),
            .separator(),
            item("Resign…", #selector(resign)),
        ])
        // Like the rail: Today, Play, Learn (Puzzles and Openings under it).
        func sub(_ i: NSMenuItem) -> NSMenuItem { i.indentationLevel = 1; return i }
        menu("Go", [
            item("Today", #selector(goToday), "1"),
            item("Play", #selector(goPlay), "2"),
            item("Learn", #selector(goLearn), "3"),
            sub(item("Puzzles", #selector(goPuzzles), "4")),
            sub(item("Openings", #selector(goOpenings), "5")),
        ])
        menu("View", [
            item("Reload", #selector(reloadPage), "r"),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        menu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
        ])
        menu("Help", [
            item("Show Engine Log", #selector(openLog)),
            item("Third-Party Notices", #selector(openNotices)),
        ])
        NSApp.mainMenu = main
    }
}

/// The window's colours in light and dark (the editor's own: web/editor.css).
enum Palette {
    static func dynamic(_ light: NSColor, _ dark: NSColor) -> NSColor {
        NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light }
    }
    static let background = dynamic(NSColor(srgbRed: 0.984, green: 0.980, blue: 0.973, alpha: 1),
                                     NSColor(srgbRed: 0.082, green: 0.075, blue: 0.059, alpha: 1))   // surface
    static let text = dynamic(NSColor(srgbRed: 0.17, green: 0.15, blue: 0.13, alpha: 1),
                              NSColor(srgbRed: 0.898, green: 0.886, blue: 0.871, alpha: 1))          // on-surface
    static let secondaryText = dynamic(NSColor(srgbRed: 0.43, green: 0.40, blue: 0.37, alpha: 1),
                                       NSColor(srgbRed: 0.804, green: 0.773, blue: 0.733, alpha: 1)) // on-surface-variant
    static let amber = dynamic(NSColor(srgbRed: 0.643, green: 0.404, blue: 0.027, alpha: 1),
                               NSColor(srgbRed: 1.0, green: 0.722, blue: 0.396, alpha: 1))           // primary
}

/// A plain view filled with the window's background, light or dark.
final class Backdrop: NSView {
    override func draw(_ dirtyRect: NSRect) {
        Palette.background.setFill()
        dirtyRect.fill()
    }
}

/// The start-up screen's loading indicator (M3 Expressive): an amber shape that
/// keeps changing (soft burst, cookie, pentagon, pill, sunny, four-leaf, oval)
/// while it turns. The same shapes as loader() in web/app.js.
final class ShapeLoader: NSView {
    private let shape = CAShapeLayer()
    private let paths: [CGPath]

    override init(frame: NSRect) {
        paths = ShapeLoader.shapes(in: CGRect(origin: .zero, size: frame.size))
        super.init(frame: frame)
        wantsLayer = true
        shape.frame = bounds
        shape.path = paths[0]
        updateColour()
        layer!.addSublayer(shape)
        isHidden = true
    }

    required init?(coder: NSCoder) { fatalError() }

    override func viewDidChangeEffectiveAppearance() { updateColour() }

    private func updateColour() {
        effectiveAppearance.performAsCurrentDrawingAppearance { self.shape.fillColor = Palette.amber.cgColor }
    }

    /// Each shape: 40 points around the centre, joined by smooth curves, so any
    /// two can morph into each other.
    static func shapes(in rect: CGRect) -> [CGPath] {
        let n = 40, radius = Double(rect.width) * 19 / 48
        let cx = Double(rect.midX), cy = Double(rect.midY)
        let lobes: (Double, Double) -> (Double) -> Double = { k, a in { t in 1 + a * cos(k * t) } }
        let squircle: (Double, Double, Double) -> (Double) -> Double = { a, b, e in
            { t in pow(pow(abs(cos(t) / a), e) + pow(abs(sin(t) / b), e), -1 / e) } }
        let polygon: (Double, Double) -> (Double) -> Double = { k, round in { t in
            let s = 2 * Double.pi / k
            let u = (t.truncatingRemainder(dividingBy: s) + s).truncatingRemainder(dividingBy: s) - s / 2
            return (1 - round) * cos(Double.pi / k) / cos(u) + round } }
        let forms = [lobes(10, 0.09), lobes(9, 0.07), polygon(5, 0.45), squircle(1, 0.58, 3),
                     lobes(8, 0.055), lobes(4, 0.11), squircle(1, 0.78, 2)]
        return forms.map { r in
            let raw: [(Double, Double)] = (0..<n).map { i in
                let t = Double(i) / Double(n) * 2 * Double.pi - Double.pi / 2
                return (cos(t) * r(t), sin(t) * r(t))
            }
            let most = raw.map { hypot($0.0, $0.1) }.max() ?? 1
            let p = raw.map { CGPoint(x: cx + $0.0 / most * radius, y: cy - $0.1 / most * radius) }
            func mid(_ a: CGPoint, _ b: CGPoint) -> CGPoint { CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2) }
            let path = CGMutablePath()
            path.move(to: mid(p[n - 1], p[0]))
            for i in 0..<n { path.addQuadCurve(to: mid(p[i], p[(i + 1) % n]), control: p[i]) }
            path.closeSubpath()
            return path
        }
    }

    func start() {
        isHidden = false
        guard shape.animation(forKey: "morph") == nil else { return }
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { return }   // Reduce motion: hold still
        let n = paths.count
        let morph = CAKeyframeAnimation(keyPath: "path")
        morph.values = paths + [paths[0]]
        morph.keyTimes = (0...n).map { NSNumber(value: Double($0) / Double(n)) }
        morph.timingFunctions = Array(repeating: CAMediaTimingFunction(controlPoints: 0.3, 0, 0, 1), count: n)
        morph.duration = Double(n) * 0.65
        morph.repeatCount = .infinity
        shape.add(morph, forKey: "morph")
        let spin = CABasicAnimation(keyPath: "transform.rotation.z")
        spin.fromValue = 0
        spin.toValue = -2 * Double.pi
        spin.duration = 3
        spin.repeatCount = .infinity
        shape.add(spin, forKey: "spin")
    }

    func stop() {
        shape.removeAllAnimations()
        isHidden = true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
