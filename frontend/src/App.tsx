import { useState, useRef, useEffect, useCallback } from 'react'
import { Send, Square, Zap, Eye, Activity, Wifi, WifiOff, RotateCcw, Settings, ChevronDown, ChevronUp, Heart, LogIn, LogOut, Smartphone, Lock, Check } from 'lucide-react'

const API_BASE = import.meta.env.VITE_API_URL || ''

interface Stats {
  success: number
  failed: number
  current_views: string
  total_proxies: number
  round: number
}

interface LogEntry {
  time: string
  message: string
  type: 'log' | 'error' | 'success' | 'info'
}

interface ReactionItem {
  emoji: string
  name: string
}

interface TgUser {
  id: number
  first_name: string
  username: string | null
}

type Tab = 'views' | 'reactions'
type AuthStep = 'credentials' | 'otp' | 'two_fa' | 'done'

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('views')

  const [postLink, setPostLink] = useState('')
  const [threads, setThreads] = useState(50)
  const [customProxies, setCustomProxies] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [stats, setStats] = useState<Stats>({ success: 0, failed: 0, current_views: '?', total_proxies: 0, round: 0 })
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [showAdvanced, setShowAdvanced] = useState(false)
  const stopRef = useRef(false)
  const logsEndRef = useRef<HTMLDivElement>(null)

  const [reactionPostLink, setReactionPostLink] = useState('')
  const [availableReactions, setAvailableReactions] = useState<ReactionItem[]>([])
  const [selectedReactions, setSelectedReactions] = useState<string[]>([])
  const [reactionLogs, setReactionLogs] = useState<LogEntry[]>([])
  const [isSendingReaction, setIsSendingReaction] = useState(false)
  const reactionLogsEndRef = useRef<HTMLDivElement>(null)

  const [authStep, setAuthStep] = useState<AuthStep>('credentials')
  const [apiId, setApiId] = useState('')
  const [apiHash, setApiHash] = useState('')
  const [phone, setPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [twoFaPassword, setTwoFaPassword] = useState('')
  const [phoneCodeHash, setPhoneCodeHash] = useState('')
  const [sessionString, setSessionString] = useState('')
  const [tgUser, setTgUser] = useState<TgUser | null>(null)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  const addLog = useCallback((message: string, type: LogEntry['type'] = 'log') => {
    const time = new Date().toLocaleTimeString()
    setLogs(prev => [...prev.slice(-200), { time, message, type }])
  }, [])

  const addReactionLog = useCallback((message: string, type: LogEntry['type'] = 'log') => {
    const time = new Date().toLocaleTimeString()
    setReactionLogs(prev => [...prev.slice(-200), { time, message, type }])
  }, [])

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  useEffect(() => {
    reactionLogsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [reactionLogs])

  useEffect(() => {
    fetch(`${API_BASE}/api/reactions`)
      .then(res => res.json())
      .then(data => setAvailableReactions(data.reactions || []))
      .catch(() => {
        setAvailableReactions([
          { emoji: '\u{1F44D}', name: 'Like' }, { emoji: '\u{1F44E}', name: 'Dislike' },
          { emoji: '\u{2764}\u{FE0F}', name: 'Heart' }, { emoji: '\u{1F525}', name: 'Fire' },
          { emoji: '\u{1F970}', name: 'Love' }, { emoji: '\u{1F44F}', name: 'Clap' },
          { emoji: '\u{1F601}', name: 'Grin' }, { emoji: '\u{1F914}', name: 'Think' },
          { emoji: '\u{1F92F}', name: 'Mind Blown' }, { emoji: '\u{1F631}', name: 'Scream' },
          { emoji: '\u{1F92C}', name: 'Angry' }, { emoji: '\u{1F622}', name: 'Cry' },
          { emoji: '\u{1F389}', name: 'Party' }, { emoji: '\u{1F929}', name: 'Star Eyes' },
          { emoji: '\u{1F92E}', name: 'Vomit' }, { emoji: '\u{1F4A9}', name: 'Poop' },
          { emoji: '\u{1F64F}', name: 'Pray' }, { emoji: '\u{1F44C}', name: 'OK' },
          { emoji: '\u{1F54A}', name: 'Dove' }, { emoji: '\u{1F921}', name: 'Clown' },
        ])
      })
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem('tg_auth')
    if (saved) {
      try {
        const data = JSON.parse(saved)
        setApiId(data.apiId || '')
        setApiHash(data.apiHash || '')
        setSessionString(data.sessionString || '')
        setTgUser(data.user || null)
        if (data.sessionString && data.user) {
          setAuthStep('done')
        }
      } catch { /* ignore */ }
    }
  }, [])

  const runLoop = useCallback(async () => {
    stopRef.current = false
    let totalSuccess = 0
    let totalFailed = 0
    let round = 0

    while (!stopRef.current) {
      round++
      let proxies: string[]
      const customList = customProxies.trim().split('\n').map(p => p.trim()).filter(Boolean)
      if (customList.length > 0) {
        proxies = customList
        addLog(`Round ${round}: Using ${proxies.length} custom proxies`, 'info')
      } else {
        addLog(`Round ${round}: Scraping fresh proxies...`, 'info')
        try {
          const res = await fetch(`${API_BASE}/api/scrape`)
          const data = await res.json()
          proxies = data.proxies || []
          addLog(`Loaded ${proxies.length} proxies`, 'success')
        } catch (err) {
          addLog(`Failed to scrape proxies: ${err}`, 'error')
          await new Promise(r => setTimeout(r, 3000))
          continue
        }
      }

      if (proxies.length === 0) {
        addLog('No proxies available. Retrying in 3s...', 'error')
        await new Promise(r => setTimeout(r, 3000))
        continue
      }

      const batchSize = 100
      for (let i = 0; i < proxies.length && !stopRef.current; i += batchSize) {
        const batch = proxies.slice(i, i + batchSize)
        addLog(`Sending batch ${Math.floor(i / batchSize) + 1} (${batch.length} proxies)...`, 'info')
        try {
          const res = await fetch(`${API_BASE}/api/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ post_link: postLink, proxies: batch, threads }),
          })
          const result = await res.json()
          if (result.error) { addLog(result.error, 'error'); stopRef.current = true; break }
          totalSuccess += result.success
          totalFailed += result.failed
          setStats({ success: totalSuccess, failed: totalFailed, current_views: result.current_views || '?', total_proxies: proxies.length, round })
          if (result.success > 0) addLog(`+${result.success} views sent (total: ${totalSuccess})`, 'success')
        } catch (err) { addLog(`Batch error: ${err}`, 'error') }
      }

      if (!stopRef.current) {
        addLog(`Round ${round} done. Success: ${totalSuccess}, Failed: ${totalFailed}. Next round in 2s...`, 'info')
        await new Promise(r => setTimeout(r, 2000))
      }
    }
  }, [postLink, threads, customProxies, addLog])

  const startViewing = () => {
    if (!postLink.trim()) return
    setLogs([]); setStats({ success: 0, failed: 0, current_views: '?', total_proxies: 0, round: 0 }); setIsRunning(true)
    addLog('Starting view booster...', 'success')
    runLoop().finally(() => { setIsRunning(false); addLog('Stopped', 'info') })
  }

  const stopViewing = () => { stopRef.current = true; addLog('Stopping...', 'info') }
  const clearLogs = () => setLogs([])
  const clearReactionLogs = () => setReactionLogs([])
  const successRate = stats.success + stats.failed > 0 ? ((stats.success / (stats.success + stats.failed)) * 100).toFixed(1) : '0.0'

  const sendCode = async () => {
    if (!apiId || !apiHash || !phone) { setAuthError('Please fill in all fields'); return }
    setAuthLoading(true); setAuthError('')
    try {
      const res = await fetch(`${API_BASE}/api/tg-auth/send-code`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_id: parseInt(apiId), api_hash: apiHash, phone }),
      })
      const data = await res.json()
      if (data.success) {
        setPhoneCodeHash(data.phone_code_hash); setSessionString(data.session_string); setAuthStep('otp')
        addReactionLog('OTP sent to your Telegram app', 'success')
      } else { setAuthError(data.error || 'Failed to send code'); addReactionLog(`Auth error: ${data.error}`, 'error') }
    } catch (err) { setAuthError(`Network error: ${err}`) }
    finally { setAuthLoading(false) }
  }

  const verifyCode = async (password?: string) => {
    setAuthLoading(true); setAuthError('')
    try {
      const res = await fetch(`${API_BASE}/api/tg-auth/verify`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_id: parseInt(apiId), api_hash: apiHash, phone, code: otpCode, phone_code_hash: phoneCodeHash, session_string: sessionString, password: password || twoFaPassword || undefined }),
      })
      const data = await res.json()
      if (data.success) {
        setSessionString(data.session_string); setTgUser(data.user); setAuthStep('done')
        localStorage.setItem('tg_auth', JSON.stringify({ apiId, apiHash, sessionString: data.session_string, user: data.user }))
        addReactionLog(`Logged in as ${data.user.first_name} (@${data.user.username || 'N/A'})`, 'success')
      } else if (data.needs_2fa) { setAuthStep('two_fa'); setAuthError('2FA password required') }
      else { setAuthError(data.error || 'Verification failed'); addReactionLog(`Auth error: ${data.error}`, 'error') }
    } catch (err) { setAuthError(`Network error: ${err}`) }
    finally { setAuthLoading(false) }
  }

  const logout = () => {
    setSessionString(''); setTgUser(null); setAuthStep('credentials'); setOtpCode(''); setTwoFaPassword(''); setPhoneCodeHash(''); setAuthError('')
    localStorage.removeItem('tg_auth'); addReactionLog('Logged out', 'info')
  }

  const toggleReaction = (emoji: string) => {
    setSelectedReactions(prev => prev.includes(emoji) ? prev.filter(r => r !== emoji) : [...prev, emoji])
  }

  const sendReactions = async () => {
    if (!reactionPostLink.trim() || selectedReactions.length === 0 || !sessionString) return
    setIsSendingReaction(true)
    addReactionLog(`Sending ${selectedReactions.length} reaction(s) to ${reactionPostLink}...`, 'info')
    try {
      const res = await fetch(`${API_BASE}/api/send-reactions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_id: parseInt(apiId), api_hash: apiHash, session_string: sessionString, post_link: reactionPostLink, reactions: selectedReactions }),
      })
      const data = await res.json()
      if (data.success) {
        addReactionLog(`${data.message}`, 'success')
        addReactionLog(`Reactions sent: ${data.reactions_sent.join(' ')}`, 'success')
        if (data.failed_reactions && data.failed_reactions.length > 0) {
          addReactionLog(`Failed reactions (max limit reached): ${data.failed_reactions.join(' ')}`, 'error')
        }
      } else {
        addReactionLog(`Error: ${data.error}`, 'error')
        if (data.failed_reactions && data.failed_reactions.length > 0) {
          addReactionLog(`Failed reactions: ${data.failed_reactions.join(' ')}`, 'error')
        }
        if (data.error?.includes('Session expired')) logout()
      }
    } catch (err) { addReactionLog(`Failed: ${err}`, 'error') }
    finally { setIsSendingReaction(false) }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="border-b border-gray-800 bg-gray-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-lg"><Eye className="w-6 h-6" /></div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">TG View Booster</h1>
              <p className="text-xs text-gray-500">Telegram Post View Increaser & Reactions</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'views' ? (
              isRunning ? (
                <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-400/10 px-3 py-1.5 rounded-full"><Wifi className="w-3 h-3" /> Running</span>
              ) : (
                <span className="flex items-center gap-1.5 text-xs text-gray-500 bg-gray-800 px-3 py-1.5 rounded-full"><WifiOff className="w-3 h-3" /> Idle</span>
              )
            ) : (
              tgUser ? (
                <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-400/10 px-3 py-1.5 rounded-full"><Check className="w-3 h-3" /> {tgUser.first_name}</span>
              ) : (
                <span className="flex items-center gap-1.5 text-xs text-yellow-500 bg-yellow-500/10 px-3 py-1.5 rounded-full"><Lock className="w-3 h-3" /> Not Logged In</span>
              )
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-4">
        <div className="flex gap-1 bg-gray-900 rounded-lg p-1 border border-gray-800">
          <button onClick={() => setActiveTab('views')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-medium transition-colors ${activeTab === 'views' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
            <Eye className="w-4 h-4" /> Views Booster
          </button>
          <button onClick={() => setActiveTab('reactions')} className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-sm font-medium transition-colors ${activeTab === 'reactions' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}>
            <Heart className="w-4 h-4" /> Reactions
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {activeTab === 'views' && (
          <>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Telegram Post Link</label>
                  <div className="flex gap-3">
                    <input type="text" value={postLink} onChange={(e) => setPostLink(e.target.value)} placeholder="https://t.me/channel/123" disabled={isRunning} className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-gray-600 disabled:opacity-50" />
                    {!isRunning ? (
                      <button onClick={startViewing} disabled={!postLink.trim()} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-6 py-3 rounded-lg font-medium text-sm transition-colors"><Send className="w-4 h-4" /> Start</button>
                    ) : (
                      <button onClick={stopViewing} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-lg font-medium text-sm transition-colors"><Square className="w-4 h-4" /> Stop</button>
                    )}
                  </div>
                </div>
                <button onClick={() => setShowAdvanced(!showAdvanced)} className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-300 transition-colors">
                  <Settings className="w-4 h-4" /> Advanced Settings {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showAdvanced && (
                  <div className="space-y-4 pt-2 border-t border-gray-800">
                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">Threads (Max Concurrent: {threads})</label>
                      <input type="range" min="10" max="100" value={threads} onChange={(e) => setThreads(Number(e.target.value))} disabled={isRunning} className="w-full accent-blue-500" />
                      <div className="flex justify-between text-xs text-gray-600 mt-1"><span>10</span><span>50</span><span>100</span></div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">Custom Proxies (optional, one per line)</label>
                      <textarea value={customProxies} onChange={(e) => setCustomProxies(e.target.value)} placeholder={"http://ip:port\nsocks5://ip:port\nLeave empty to auto-scrape free proxies"} disabled={isRunning} rows={4} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-gray-600 disabled:opacity-50 resize-none font-mono" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <div className="flex items-center gap-2 text-gray-500 text-xs mb-1"><Eye className="w-3.5 h-3.5" /> Current Views</div>
                <div className="text-2xl font-bold text-white">{stats.current_views}</div>
              </div>
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <div className="flex items-center gap-2 text-emerald-500 text-xs mb-1"><Zap className="w-3.5 h-3.5" /> Views Sent</div>
                <div className="text-2xl font-bold text-emerald-400">{stats.success}</div>
              </div>
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <div className="flex items-center gap-2 text-red-500 text-xs mb-1"><Activity className="w-3.5 h-3.5" /> Failed</div>
                <div className="text-2xl font-bold text-red-400">{stats.failed}</div>
              </div>
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                <div className="flex items-center gap-2 text-gray-500 text-xs mb-1"><Wifi className="w-3.5 h-3.5" /> Proxies</div>
                <div className="text-2xl font-bold text-white">{stats.total_proxies}</div>
              </div>
              <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 col-span-2 md:col-span-1">
                <div className="flex items-center gap-2 text-blue-500 text-xs mb-1"><RotateCcw className="w-3.5 h-3.5" /> Round / Rate</div>
                <div className="text-2xl font-bold text-blue-400">{stats.round} <span className="text-sm text-gray-500">/ {successRate}%</span></div>
              </div>
            </div>

            {isRunning && stats.success + stats.failed > 0 && (
              <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(parseFloat(successRate), 100)}%` }} />
              </div>
            )}

            <div className="bg-gray-900 rounded-xl border border-gray-800">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
                <h3 className="text-sm font-medium text-gray-400">Live Logs</h3>
                <button onClick={clearLogs} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">Clear</button>
              </div>
              <div className="h-72 overflow-y-auto p-4 space-y-1 scrollbar-thin font-mono text-xs">
                {logs.length === 0 && <div className="text-gray-600 text-center py-8">Logs will appear here when you start...</div>}
                {logs.map((log, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="text-gray-600 flex-shrink-0">{log.time}</span>
                    <span className={log.type === 'error' ? 'text-red-400' : log.type === 'success' ? 'text-emerald-400' : log.type === 'info' ? 'text-blue-400' : 'text-gray-400'}>{log.message}</span>
                  </div>
                ))}
                <div ref={logsEndRef} />
              </div>
            </div>
          </>
        )}

        {activeTab === 'reactions' && (
          <>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
              <div className="flex items-center gap-2 mb-4">
                <LogIn className="w-5 h-5 text-purple-400" />
                <h2 className="text-lg font-semibold">Telegram Login</h2>
                {authStep === 'done' && tgUser && <span className="ml-auto text-xs text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-full">Logged in as {tgUser.first_name}</span>}
              </div>
              <p className="text-xs text-gray-500 mb-4">Reactions require Telegram API access. Get your API ID & Hash from <a href="https://my.telegram.org/auth" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:text-purple-300 underline">my.telegram.org</a></p>

              {authStep === 'credentials' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">API ID</label>
                      <input type="text" value={apiId} onChange={(e) => setApiId(e.target.value)} placeholder="12345678" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 placeholder-gray-600" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">API Hash</label>
                      <input type="password" value={apiHash} onChange={(e) => setApiHash(e.target.value)} placeholder="abc123def456..." className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 placeholder-gray-600" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Phone Number (with country code)</label>
                    <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 placeholder-gray-600" />
                  </div>
                  {authError && <p className="text-red-400 text-xs">{authError}</p>}
                  <button onClick={sendCode} disabled={authLoading || !apiId || !apiHash || !phone} className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-5 py-2.5 rounded-lg font-medium text-sm transition-colors">
                    <Smartphone className="w-4 h-4" /> {authLoading ? 'Sending...' : 'Send OTP'}
                  </button>
                </div>
              )}

              {authStep === 'otp' && (
                <div className="space-y-3">
                  <p className="text-sm text-gray-400">Enter the code sent to your Telegram app</p>
                  <input type="text" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="12345" maxLength={6} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 placeholder-gray-600 tracking-widest text-center text-lg" />
                  {authError && <p className="text-red-400 text-xs">{authError}</p>}
                  <div className="flex gap-2">
                    <button onClick={() => verifyCode()} disabled={authLoading || !otpCode} className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-5 py-2.5 rounded-lg font-medium text-sm transition-colors"><Check className="w-4 h-4" /> {authLoading ? 'Verifying...' : 'Verify'}</button>
                    <button onClick={() => { setAuthStep('credentials'); setAuthError('') }} className="text-gray-500 hover:text-gray-300 px-4 py-2.5 text-sm transition-colors">Back</button>
                  </div>
                </div>
              )}

              {authStep === 'two_fa' && (
                <div className="space-y-3">
                  <p className="text-sm text-gray-400">Enter your 2FA password</p>
                  <input type="password" value={twoFaPassword} onChange={(e) => setTwoFaPassword(e.target.value)} placeholder="Your 2FA password" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 placeholder-gray-600" />
                  {authError && <p className="text-red-400 text-xs">{authError}</p>}
                  <div className="flex gap-2">
                    <button onClick={() => verifyCode(twoFaPassword)} disabled={authLoading || !twoFaPassword} className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-5 py-2.5 rounded-lg font-medium text-sm transition-colors"><Lock className="w-4 h-4" /> {authLoading ? 'Verifying...' : 'Submit'}</button>
                    <button onClick={() => { setAuthStep('credentials'); setAuthError('') }} className="text-gray-500 hover:text-gray-300 px-4 py-2.5 text-sm transition-colors">Back</button>
                  </div>
                </div>
              )}

              {authStep === 'done' && tgUser && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-lg font-bold">{tgUser.first_name[0]}</div>
                    <div>
                      <p className="text-sm font-medium">{tgUser.first_name}</p>
                      <p className="text-xs text-gray-500">@{tgUser.username || 'N/A'} &middot; ID: {tgUser.id}</p>
                    </div>
                  </div>
                  <button onClick={logout} className="flex items-center gap-2 text-red-400 hover:text-red-300 bg-red-400/10 hover:bg-red-400/20 px-3 py-2 rounded-lg text-sm transition-colors"><LogOut className="w-4 h-4" /> Logout</button>
                </div>
              )}
            </div>

            <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><Heart className="w-5 h-5 text-pink-400" /> Send Reactions</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Telegram Post Link</label>
                  <input type="text" value={reactionPostLink} onChange={(e) => setReactionPostLink(e.target.value)} placeholder="https://t.me/channel/123" disabled={authStep !== 'done'} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent placeholder-gray-600 disabled:opacity-50" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Select Reactions ({selectedReactions.length} selected)</label>
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                    {availableReactions.map((r) => (
                      <button key={r.emoji} onClick={() => toggleReaction(r.emoji)} disabled={authStep !== 'done'} title={r.name} className={`text-2xl p-2 rounded-lg transition-all hover:scale-110 disabled:opacity-30 ${selectedReactions.includes(r.emoji) ? 'bg-purple-600/30 ring-2 ring-purple-500 scale-110' : 'bg-gray-800 hover:bg-gray-700'}`}>
                        {r.emoji}
                      </button>
                    ))}
                  </div>
                  {selectedReactions.length > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-xs text-gray-500">Selected:</span>
                      <div className="flex gap-1">{selectedReactions.map(r => <span key={r} className="text-lg cursor-pointer hover:opacity-50" onClick={() => toggleReaction(r)}>{r}</span>)}</div>
                      <button onClick={() => setSelectedReactions([])} className="text-xs text-gray-600 hover:text-gray-300 ml-auto">Clear all</button>
                    </div>
                  )}
                </div>
                <button onClick={sendReactions} disabled={isSendingReaction || authStep !== 'done' || !reactionPostLink.trim() || selectedReactions.length === 0} className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-6 py-3 rounded-lg font-medium text-sm transition-colors w-full justify-center">
                  <Heart className="w-4 h-4" /> {isSendingReaction ? 'Sending Reactions...' : `Send ${selectedReactions.length} Reaction(s)`}
                </button>
                {authStep !== 'done' && <p className="text-xs text-yellow-500/70 text-center">Please login to your Telegram account above to use reactions</p>}
              </div>
            </div>

            <div className="bg-gray-900 rounded-xl border border-gray-800">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
                <h3 className="text-sm font-medium text-gray-400">Reaction Logs</h3>
                <button onClick={clearReactionLogs} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">Clear</button>
              </div>
              <div className="h-48 overflow-y-auto p-4 space-y-1 scrollbar-thin font-mono text-xs">
                {reactionLogs.length === 0 && <div className="text-gray-600 text-center py-8">Reaction logs will appear here...</div>}
                {reactionLogs.map((log, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="text-gray-600 flex-shrink-0">{log.time}</span>
                    <span className={log.type === 'error' ? 'text-red-400' : log.type === 'success' ? 'text-emerald-400' : log.type === 'info' ? 'text-purple-400' : 'text-gray-400'}>{log.message}</span>
                  </div>
                ))}
                <div ref={reactionLogsEndRef} />
              </div>
            </div>
          </>
        )}

        <div className="text-center text-xs text-gray-700 py-4">TG View Booster &mdash; Auto proxy scraping, multi-threaded view sender &amp; reactions</div>
      </div>
    </div>
  )
}

export default App
