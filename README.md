# TG View Booster

Telegram Post View Increaser with a sleek dark UI. Deployable on **Vercel** with Python serverless API + React frontend.

## Features

- Paste any Telegram public post link and boost views
- Auto-scrapes free HTTP/SOCKS5 proxies or use your own custom proxies
- Real-time stats: views sent, failed, current view count, success rate
- Live logs panel with color-coded messages
- Adjustable concurrency (threads)
- Runs in continuous rounds until you stop
- Dark mode UI

## Deploy to Vercel

1. Fork/clone this repo
2. Go to [vercel.com](https://vercel.com) and import the repo
3. Deploy - Vercel will auto-detect the config from `vercel.json`
4. Your app will be live!

## Project Structure

```
/
├── api/
│   ├── index.py           # FastAPI serverless backend
│   └── requirements.txt   # Python dependencies
├── frontend/
│   ├── src/App.tsx         # React frontend
│   ├── package.json
│   └── ...
├── vercel.json             # Vercel deployment config
└── README.md
```

## Local Development

### Backend
```bash
cd api
pip install -r requirements.txt
uvicorn index:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
# Set API URL for local dev
echo "VITE_API_URL=http://localhost:8000" > .env
npm run dev
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/scrape` | Scrape free proxies |
| POST | `/api/send` | Send views using proxies batch |

## How It Works

1. Frontend sends request to scrape proxies (or uses custom ones)
2. Proxies are sent in batches to the `/api/send` endpoint
3. Backend uses each proxy to send a view to the Telegram post
4. Results are returned and displayed in real-time
5. Process repeats in rounds until stopped
