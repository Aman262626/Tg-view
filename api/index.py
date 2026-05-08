from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import asyncio
import aiohttp
import random
from typing import Optional
from telethon import TelegramClient, functions, types
from telethon.sessions import StringSession

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0",
]

PROXY_SOURCES = [
    "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=5000&country=all",
    "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=socks5&timeout=5000&country=all",
]


def parse_telegram_link(link: str):
    link = link.strip().rstrip("/")
    parts = link.split("/")
    if len(parts) >= 2:
        return parts[-2], parts[-1]
    return None, None


class ScrapeResponse(BaseModel):
    proxies: list[str]
    count: int


class SendRequest(BaseModel):
    post_link: str
    proxies: list[str]
    threads: int = 50


class SendResult(BaseModel):
    success: int
    failed: int
    current_views: str
    processed: int


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/scrape")
async def scrape_proxies():
    proxies: list[str] = []
    async with aiohttp.ClientSession() as session:
        for url in PROXY_SOURCES:
            try:
                async with session.get(url, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                    text = await resp.text()
                    for line in text.strip().split("\n"):
                        line = line.strip()
                        if line and ":" in line:
                            prefix = "socks5://" if "socks5" in url else "http://"
                            proxies.append(f"{prefix}{line}")
            except Exception:
                pass
    random.shuffle(proxies)
    return ScrapeResponse(proxies=proxies, count=len(proxies))


async def send_single_view(channel: str, msgid: str, proxy: str) -> dict:
    ua = random.choice(USER_AGENTS)
    proxy_url = proxy if "://" in proxy else f"http://{proxy}"
    try:
        connector = aiohttp.TCPConnector(ssl=False)
        async with aiohttp.ClientSession(connector=connector) as session:
            async with session.get(
                f"https://t.me/{channel}/{msgid}",
                proxy=proxy_url,
                timeout=aiohttp.ClientTimeout(total=10),
                headers={"User-Agent": ua},
            ) as resp:
                cookies = resp.headers.get("set-cookie", "")
                cookie = cookies.split(";")[0] if cookies else ""

            h1 = {
                "Accept": "*/*",
                "Accept-Language": "en-US,en;q=0.9",
                "Connection": "keep-alive",
                "Content-type": "application/x-www-form-urlencoded",
                "Cookie": cookie,
                "Host": "t.me",
                "Origin": "https://t.me",
                "Referer": f"https://t.me/{channel}/{msgid}?embed=1",
                "User-Agent": ua,
            }

            async with session.post(
                f"https://t.me/{channel}/{msgid}?embed=1",
                json={"_rl": "1"},
                headers=h1,
                proxy=proxy_url,
                timeout=aiohttp.ClientTimeout(total=10),
            ) as resp:
                text = await resp.text()
                key = text.split('data-view="')[1].split('"')[0]
                try:
                    now_view = text.split('<span class="tgme_widget_message_views">')[1].split("</span>")[0]
                except Exception:
                    now_view = "?"

            h2 = {
                "Accept": "*/*",
                "Accept-Language": "en-US,en;q=0.9",
                "Connection": "keep-alive",
                "Cookie": cookie,
                "Host": "t.me",
                "Referer": f"https://t.me/{channel}/{msgid}?embed=1",
                "User-Agent": ua,
                "X-Requested-With": "XMLHttpRequest",
            }

            async with session.get(
                f"https://t.me/v/?views={key}",
                headers=h2,
                proxy=proxy_url,
                timeout=aiohttp.ClientTimeout(total=10),
            ) as resp:
                result = await resp.text()
                if result.strip() == "true":
                    return {"ok": True, "views": now_view}
                return {"ok": False, "views": now_view}
    except Exception:
        return {"ok": False, "views": "?"}


AVAILABLE_REACTIONS = [
    {"emoji": "👍", "name": "Like"},
    {"emoji": "👎", "name": "Dislike"},
    {"emoji": "❤️", "name": "Heart"},
    {"emoji": "🔥", "name": "Fire"},
    {"emoji": "🥰", "name": "Love"},
    {"emoji": "👏", "name": "Clap"},
    {"emoji": "😁", "name": "Grin"},
    {"emoji": "🤔", "name": "Think"},
    {"emoji": "🤯", "name": "Mind Blown"},
    {"emoji": "😱", "name": "Scream"},
    {"emoji": "🤬", "name": "Angry"},
    {"emoji": "😢", "name": "Cry"},
    {"emoji": "🎉", "name": "Party"},
    {"emoji": "🤩", "name": "Star Eyes"},
    {"emoji": "🤮", "name": "Vomit"},
    {"emoji": "💩", "name": "Poop"},
    {"emoji": "🙏", "name": "Pray"},
    {"emoji": "👌", "name": "OK"},
    {"emoji": "🕊", "name": "Dove"},
    {"emoji": "🤡", "name": "Clown"},
    {"emoji": "🥱", "name": "Yawn"},
    {"emoji": "🥴", "name": "Woozy"},
    {"emoji": "😍", "name": "Heart Eyes"},
    {"emoji": "🐳", "name": "Whale"},
    {"emoji": "🌚", "name": "Moon"},
    {"emoji": "🌭", "name": "Hotdog"},
    {"emoji": "💯", "name": "100"},
    {"emoji": "🤣", "name": "ROFL"},
    {"emoji": "⚡️", "name": "Lightning"},
    {"emoji": "🍌", "name": "Banana"},
    {"emoji": "🏆", "name": "Trophy"},
    {"emoji": "💔", "name": "Broken Heart"},
    {"emoji": "🤨", "name": "Raised Brow"},
    {"emoji": "😐", "name": "Neutral"},
    {"emoji": "🍓", "name": "Strawberry"},
    {"emoji": "🍾", "name": "Champagne"},
    {"emoji": "💋", "name": "Kiss"},
    {"emoji": "🖕", "name": "Middle Finger"},
    {"emoji": "😈", "name": "Devil"},
    {"emoji": "😴", "name": "Sleep"},
    {"emoji": "😭", "name": "Sob"},
    {"emoji": "🤓", "name": "Nerd"},
    {"emoji": "👻", "name": "Ghost"},
    {"emoji": "👀", "name": "Eyes"},
    {"emoji": "🎃", "name": "Pumpkin"},
    {"emoji": "🙈", "name": "See No Evil"},
    {"emoji": "😇", "name": "Angel"},
    {"emoji": "😘", "name": "Blow Kiss"},
    {"emoji": "🤗", "name": "Hug"},
    {"emoji": "🫡", "name": "Salute"},
    {"emoji": "🤝", "name": "Handshake"},
    {"emoji": "🎅", "name": "Santa"},
    {"emoji": "🎄", "name": "Tree"},
    {"emoji": "☃️", "name": "Snowman"},
    {"emoji": "💅", "name": "Nail Polish"},
    {"emoji": "🤪", "name": "Zany"},
    {"emoji": "🗿", "name": "Moai"},
    {"emoji": "🆒", "name": "Cool"},
    {"emoji": "💘", "name": "Cupid"},
    {"emoji": "🙊", "name": "Speak No Evil"},
    {"emoji": "😎", "name": "Sunglasses"},
    {"emoji": "👾", "name": "Alien"},
    {"emoji": "🤷", "name": "Shrug"},
    {"emoji": "😡", "name": "Rage"},
]


class TgAuthSendCodeRequest(BaseModel):
    api_id: int
    api_hash: str
    phone: str


class TgAuthVerifyRequest(BaseModel):
    api_id: int
    api_hash: str
    phone: str
    code: str
    phone_code_hash: str
    session_string: str
    password: Optional[str] = None


class TgReactionRequest(BaseModel):
    api_id: int
    api_hash: str
    session_string: str
    post_link: str
    reactions: list[str]


@app.get("/api/reactions")
async def get_reactions():
    return {"reactions": AVAILABLE_REACTIONS}


@app.post("/api/tg-auth/send-code")
async def tg_auth_send_code(req: TgAuthSendCodeRequest):
    try:
        client = TelegramClient(StringSession(), req.api_id, req.api_hash)
        await client.connect()
        result = await client.send_code_request(req.phone)
        session_string = client.session.save()
        await client.disconnect()
        return {
            "success": True,
            "phone_code_hash": result.phone_code_hash,
            "session_string": session_string,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/api/tg-auth/verify")
async def tg_auth_verify(req: TgAuthVerifyRequest):
    try:
        client = TelegramClient(StringSession(req.session_string), req.api_id, req.api_hash)
        await client.connect()

        try:
            await client.sign_in(req.phone, req.code, phone_code_hash=req.phone_code_hash)
        except Exception as e:
            if "Two-steps verification" in str(e) or "SessionPasswordNeeded" in str(e.__class__.__name__):
                if req.password:
                    await client.sign_in(password=req.password)
                else:
                    await client.disconnect()
                    return {"success": False, "needs_2fa": True, "error": "2FA password required"}
            else:
                raise

        session_string = client.session.save()
        me = await client.get_me()
        await client.disconnect()
        return {
            "success": True,
            "session_string": session_string,
            "user": {"id": me.id, "first_name": me.first_name, "username": me.username},
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/api/send-reactions")
async def send_reactions(req: TgReactionRequest):
    channel, msgid = parse_telegram_link(req.post_link)
    if not channel or not msgid:
        return {"error": "Invalid Telegram post link. Use format: https://t.me/channel/123"}

    try:
        client = TelegramClient(StringSession(req.session_string), req.api_id, req.api_hash)
        await client.connect()

        if not await client.is_user_authorized():
            await client.disconnect()
            return {"error": "Session expired. Please login again."}

        entity = await client.get_entity(channel)
        msg_id = int(msgid)

        reaction_objects = [types.ReactionEmoji(emoticon=r) for r in req.reactions]

        try:
            await client(functions.messages.SendReactionRequest(
                peer=entity,
                msg_id=msg_id,
                big=True,
                add_to_recent=True,
                reaction=reaction_objects,
            ))
            await client.disconnect()
            return {
                "success": True,
                "message": f"Sent {len(req.reactions)} reaction(s) to {channel}/{msgid}",
                "reactions_sent": req.reactions,
                "failed_reactions": [],
            }
        except Exception:
            pass

        successful_reactions: list[str] = []
        failed_reactions: list[str] = []

        for r in req.reactions:
            try:
                attempt = successful_reactions + [r]
                objs = [types.ReactionEmoji(emoticon=e) for e in attempt]
                await client(functions.messages.SendReactionRequest(
                    peer=entity,
                    msg_id=msg_id,
                    big=True,
                    add_to_recent=True,
                    reaction=objs,
                ))
                successful_reactions.append(r)
            except Exception:
                failed_reactions.append(r)

        await client.disconnect()

        if successful_reactions:
            return {
                "success": True,
                "message": f"Sent {len(successful_reactions)} reaction(s) to {channel}/{msgid}",
                "reactions_sent": successful_reactions,
                "failed_reactions": failed_reactions,
            }
        return {
            "success": False,
            "error": "Could not send any reactions. The message may have reached the maximum unique reaction limit.",
            "reactions_sent": [],
            "failed_reactions": failed_reactions,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/api/send")
async def send_views(req: SendRequest):
    channel, msgid = parse_telegram_link(req.post_link)
    if not channel or not msgid:
        return {"error": "Invalid Telegram post link. Use format: https://t.me/channel/123"}

    batch = req.proxies[:100]
    threads = min(req.threads, 100)

    sem = asyncio.Semaphore(threads)
    success = 0
    failed = 0
    current_views = "?"

    async def worker(proxy: str):
        nonlocal success, failed, current_views
        async with sem:
            result = await send_single_view(channel, msgid, proxy)
            if result["ok"]:
                success += 1
                if result["views"] != "?":
                    current_views = result["views"]
            else:
                failed += 1

    tasks = [asyncio.create_task(worker(p)) for p in batch]
    await asyncio.gather(*tasks, return_exceptions=True)

    return SendResult(
        success=success,
        failed=failed,
        current_views=current_views,
        processed=len(batch),
    )
