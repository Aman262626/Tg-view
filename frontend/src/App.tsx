import { useState, useRef, useEffect, useCallback } from 'react'
import { Send, Square, Zap, Eye, Activity, Wifi, WifiOff, RotateCcw, Settings, ChevronDown, ChevronUp } from 'lucide-react'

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

function App() {
  const [postLink, setPostLink] = useState('')
  const [threads, setThreads] = useState(50)
  const [customProxies, setCustomProxies] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [stats, setStats] = useState<Stats>({ success: 0, failed: 0, current_views: '?', total_proxies: 0, round: 0 })
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [showAdvanced, setShowAdvanced] = useState(false)
  const stopRef = useRef(false)
  const logsEndRef = useRef<HTMLDivElement>(null)

  const addLog = useCallback((message: string, type: LogEntry['type'] = 'log') => {
    const time = new Date().toLocaleTimeString()
    setLogs(prev => [...prev.slice(-200), { time, message, type }])
  }, [])

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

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
            body: JSON.stringify({
              post_link: postLink,
              proxies: batch,
              threads: threads,
            }),
          })
          const result = await res.json()

          if (result.error) {
            addLog(result.error, 'error')
            stopRef.current = true
            break
          }

          totalSuccess += result.success
          totalFailed += result.failed

          setStats({
            success: totalSuccess,
            failed: totalFailed,
            current_views: result.current_views || '?',
            total_proxies: proxies.length,
            round: round,
          })

          if (result.success > 0) {
            addLog(`+${result.success} views sent (total: ${totalSuccess})`, 'success')
          }
        } catch (err) {
          addLog(`Batch error: ${err}`, 'error')
        }
      }

      if (!stopRef.current) {
        addLog(`Round ${round} done. Success: ${totalSuccess}, Failed: ${totalFailed}. Next round in 2s...`, 'info')
        await new Promise(r => setTimeout(r, 2000))
      }
    }
  }, [postLink, threads, customProxies, addLog])

  const startViewing = () => {
    if (!postLink.trim()) return
    setLogs([])
    setStats({ success: 0, failed: 0, current_views: '?', total_proxies: 0, round: 0 })
    setIsRunning(true)
    addLog('Starting view booster...', 'success')
    runLoop().finally(() => {
      setIsRunning(false)
      addLog('Stopped', 'info')
    })
  }

  const stopViewing = () => {
    stopRef.current = true
    addLog('Stopping...', 'info')
  }

  const clearLogs = () => setLogs([])

  const successRate = stats.success + stats.failed > 0
    ? ((stats.success / (stats.success + stats.failed)) * 100).toFixed(1)
    : '0.0'

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-lg">
              <Eye className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">TG View Booster</h1>
              <p className="text-xs text-gray-500">Telegram Post View Increaser</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isRunning ? (
              <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-400/10 px-3 py-1.5 rounded-full">
                <Wifi className="w-3 h-3" /> Running
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs text-gray-500 bg-gray-800 px-3 py-1.5 rounded-full">
                <WifiOff className="w-3 h-3" /> Idle
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Input Section */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Telegram Post Link
              </label>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={postLink}
                  onChange={(e) => setPostLink(e.target.value)}
                  placeholder="https://t.me/channel/123"
                  disabled={isRunning}
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-gray-600 disabled:opacity-50"
                />
                {!isRunning ? (
                  <button
                    onClick={startViewing}
                    disabled={!postLink.trim()}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-6 py-3 rounded-lg font-medium text-sm transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Start
                  </button>
                ) : (
                  <button
                    onClick={stopViewing}
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-lg font-medium text-sm transition-colors"
                  >
                    <Square className="w-4 h-4" />
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Advanced Settings Toggle */}
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-300 transition-colors"
            >
              <Settings className="w-4 h-4" />
              Advanced Settings
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="space-y-4 pt-2 border-t border-gray-800">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Threads (Max Concurrent: {threads})
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={threads}
                    onChange={(e) => setThreads(Number(e.target.value))}
                    disabled={isRunning}
                    className="w-full accent-blue-500"
                  />
                  <div className="flex justify-between text-xs text-gray-600 mt-1">
                    <span>10</span>
                    <span>50</span>
                    <span>100</span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Custom Proxies (optional, one per line)
                  </label>
                  <textarea
                    value={customProxies}
                    onChange={(e) => setCustomProxies(e.target.value)}
                    placeholder={"http://ip:port\nsocks5://ip:port\nLeave empty to auto-scrape free proxies"}
                    disabled={isRunning}
                    rows={4}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-gray-600 disabled:opacity-50 resize-none font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
              <Eye className="w-3.5 h-3.5" />
              Current Views
            </div>
            <div className="text-2xl font-bold text-white">{stats.current_views}</div>
          </div>
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
            <div className="flex items-center gap-2 text-emerald-500 text-xs mb-1">
              <Zap className="w-3.5 h-3.5" />
              Views Sent
            </div>
            <div className="text-2xl font-bold text-emerald-400">{stats.success}</div>
          </div>
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
            <div className="flex items-center gap-2 text-red-500 text-xs mb-1">
              <Activity className="w-3.5 h-3.5" />
              Failed
            </div>
            <div className="text-2xl font-bold text-red-400">{stats.failed}</div>
          </div>
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
              <Wifi className="w-3.5 h-3.5" />
              Proxies
            </div>
            <div className="text-2xl font-bold text-white">{stats.total_proxies}</div>
          </div>
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 text-blue-500 text-xs mb-1">
              <RotateCcw className="w-3.5 h-3.5" />
              Round / Rate
            </div>
            <div className="text-2xl font-bold text-blue-400">
              {stats.round} <span className="text-sm text-gray-500">/ {successRate}%</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        {isRunning && stats.success + stats.failed > 0 && (
          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(parseFloat(successRate), 100)}%` }}
            />
          </div>
        )}

        {/* Logs */}
        <div className="bg-gray-900 rounded-xl border border-gray-800">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
            <h3 className="text-sm font-medium text-gray-400">Live Logs</h3>
            <button onClick={clearLogs} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">
              Clear
            </button>
          </div>
          <div className="h-72 overflow-y-auto p-4 space-y-1 scrollbar-thin font-mono text-xs">
            {logs.length === 0 && (
              <div className="text-gray-600 text-center py-8">
                Logs will appear here when you start...
              </div>
            )}
            {logs.map((log, i) => (
              <div key={i} className="flex gap-3">
                <span className="text-gray-600 flex-shrink-0">{log.time}</span>
                <span className={
                  log.type === 'error' ? 'text-red-400' :
                  log.type === 'success' ? 'text-emerald-400' :
                  log.type === 'info' ? 'text-blue-400' :
                  'text-gray-400'
                }>
                  {log.message}
                </span>
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-xs text-gray-700 py-4">
          TG View Booster &mdash; Auto proxy scraping &amp; multi-threaded view sender
        </div>
      </div>
    </div>
  )
}

export default App
