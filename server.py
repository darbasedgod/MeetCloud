"""MeetCloud — локальный каталог мероприятий. Python 3.10+."""
import base64
import hashlib
import hmac
import json
import mimetypes
import os
import secrets
import socket
import sqlite3
import sys
import time
import webbrowser
from contextlib import closing
from datetime import date, datetime, timedelta
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
DATABASE = Path(os.getenv("MEET_DB", ROOT / "meetcloud.db"))
PORT = int(os.getenv("MEET_PORT", 8765))
HOST = f"127.0.0.1:{PORT}"
CATEGORIES = ["Конференция","Фестиваль","Выставка","Спорт","Мастер-класс","Концерт","Встреча","Хакатон","Театр","Другое"]
EXAMPLES = [
    ("Tech Future Summit", "Москва", "Центр «Цифровой октябрь»", "10:00", 2, "Tech Future", "Доклады о нейросетях и облачных технологиях. После обеда команды представят свои проекты и ответят на вопросы гостей."),
    ("Фестиваль «На волне»", "Санкт-Петербург", "Севкабель Порт", "18:00", 4, "Волна", "Инди-группы и электронные музыканты выступят на двух сценах у залива. В программе также виниловый маркет и фуд-корт."),
    ("Искусство в цвете", "Москва", "ЦСИ Винзавод", "12:00", 6, "Галерея «Форма»", "Выставка современной абстрактной живописи. Куратор проведёт экскурсию по залам и расскажет, как художники работают с цветом."),
    ("Городской забег 10 км", "Казань", "Парк Горького", "09:00", 9, "Клуб «Темп»", "Открытый забег по аллеям парка. Выдача номеров у центрального входа за час до старта."),
    ("Керамика с нуля", "Москва", "Студия «Глина»", "14:30", 11, "Студия «Глина»", "Слепим чашку на гончарном круге и подберём глазурь. Материалы и обжиг включены."),
    ("Джаз при свечах", "Санкт-Петербург", "Клуб JFC", "19:30", 14, "Jazz Lab", "Вечер джазовых стандартов и авторских импровизаций для саксофона, фортепиано и контрабаса."),
    ("Завтрак с дизайнером", "Москва", "Кафе «Утро»", "11:00", 20, "Дизайн-клуб", "Обсудим первые проекты и разберём портфолио участников за чашкой кофе."),
    ("Код города", "Казань", "ИТ-парк", "10:00", -5, "Dev Club", "Команды создали прототипы городских сервисов. Жюри выбрало приложение для поиска доступных маршрутов."),
    ("Вечер коротких пьес", "Москва", "Театр «Практика»", "19:00", -12, "Новая сцена", "Актёры прочитали три одноактные пьесы. Зрители обсудили постановки с режиссёром.")
]


def connect():
    db = sqlite3.connect(DATABASE, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def initialize():
    with closing(connect()) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(
          id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT, admin INTEGER);
        CREATE TABLE IF NOT EXISTS sessions(
          token TEXT PRIMARY KEY, user INTEGER REFERENCES users, expires INTEGER);
        CREATE TABLE IF NOT EXISTS events(
          id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER REFERENCES users, title TEXT,
          category TEXT, city TEXT, place TEXT, start TEXT, organizer TEXT, description TEXT,
          version INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS photos(
          id INTEGER PRIMARY KEY AUTOINCREMENT, event INTEGER REFERENCES events ON DELETE CASCADE,
          position INTEGER, data BLOB);
        CREATE TABLE IF NOT EXISTS favorites(
          user INTEGER REFERENCES users, event INTEGER REFERENCES events ON DELETE CASCADE,
          PRIMARY KEY(user,event));
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY);
        """)
        if db.execute("SELECT 1 FROM settings").fetchone():
            return
        db.execute("INSERT INTO settings VALUES ('initialized')")
        for i, (title, city, place, hour, offset, org, info) in enumerate(EXAMPLES):
            start = str(date.today() + timedelta(days=offset)) + 'T' + hour
            event = db.execute("""INSERT INTO events(title,category,city,place,start,organizer,description)
                VALUES (?,?,?,?,?,?,?)""", (title,CATEGORIES[i],city,place,start,org,info)).lastrowid
            data = (ROOT / "covers" / f"{i+1}.jpg").read_bytes()
            db.execute("INSERT INTO photos(event,position,data) VALUES (?,0,?)", (event,data))


class Problem(Exception):
    def __init__(self, message, code=400):
        self.code = code
        super().__init__(message)


def password(value, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", value.encode(), bytes.fromhex(salt), 600000)
    return salt + ":" + digest.hex()


def field(data, key, limit, required=True):
    value = data.get(key, "")
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise Problem("Проверьте заполнение полей.")
    return value.strip()


def save_event(db, data, user, event):
    values = [field(data, key, limit, key not in ("description","organizer")) for key,limit in
              [("title",100),("category",40),("city",60),("place",120),("start",16),
               ("organizer",100),("description",5000)]]
    if values[1] not in CATEGORIES or datetime.strptime(values[4], "%Y-%m-%dT%H:%M").isoformat(timespec="minutes") != values[4]:
        raise Problem("Проверьте дату и категорию.")
    if event:
        eid = event["id"]
        db.execute("""UPDATE events SET title=?,category=?,city=?,place=?,start=?,organizer=?,
                   description=?,version=version+1 WHERE id=?""", (*values,eid))
    else:
        eid = db.execute("""INSERT INTO events(title,category,city,place,start,organizer,description,owner)
                            VALUES (?,?,?,?,?,?,?,?)""", (*values,user["id"])).lastrowid
    images = data.get("photos", [])
    if not isinstance(images,list) or len(images)>6:
        raise Problem("Допускается до 6 фотографий.")
    old = {r[0] for r in db.execute("SELECT id FROM photos WHERE event=?", (eid,))}
    for n, photo in enumerate(images):
        if type(photo) is int and photo in old:
            old.remove(photo)
            db.execute("UPDATE photos SET position=? WHERE id=?", (n,photo))
        elif isinstance(photo,str) and photo.startswith("data:image/jpeg;base64,"):
            raw = base64.b64decode(photo.split(",",1)[1],validate=True)
            if len(raw)>2500000 or not raw.startswith(b"\xff\xd8\xff"):
                raise Problem("Не удалось сохранить фотографию. Выберите файл поменьше.")
            db.execute("INSERT INTO photos(event,position,data) VALUES (?,?,?)", (eid,n,raw))
        else:
            raise Problem("Некорректная фотография.")
    db.executemany("DELETE FROM photos WHERE id=?", [(i,) for i in old])
    return {"id": eid}


class Site(BaseHTTPRequestHandler):
    def send_data(self, content, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(content)))
        self.send_header("Cache-Control","no-store" if "json" in mime else "no-cache")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'")
        if hasattr(self,"cookie"):
            self.send_header("Set-Cookie",self.cookie)
        self.end_headers()
        self.wfile.write(content)

    def json(self, data, status=200):
        self.send_data(json.dumps(data).encode(),"application/json",status)

    def identify(self, db):
        token = SimpleCookie(self.headers.get("Cookie","")).get("mc_session")
        self.token = token.value if token else ""
        row = db.execute("""SELECT id,name,email,admin FROM users JOIN sessions ON user=id
                            WHERE token=? AND expires>?""",(self.token,time.time())).fetchone()
        return dict(row) if row else None

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/","/app.js","/style.css","/logo.svg"):
            file = ROOT / ("index.html" if path=="/" else path[1:])
            mime = "text/javascript" if file.suffix==".js" else mimetypes.guess_type(file)[0]
            return self.send_data(file.read_bytes(),mime+"; charset=utf-8")
        with closing(connect()) as db:
            if path.startswith("/photo/"):
                row = db.execute("SELECT data FROM photos WHERE id=?", (path[7:],)).fetchone()
                if row:
                    return self.send_data(row[0],"image/jpeg")
            if path=="/api":
                db.execute("BEGIN")
                user = self.identify(db)
                uid = user["id"] if user else 0
                events = [dict(r,photos=[]) for r in db.execute("""SELECT events.*,
                    EXISTS(SELECT 1 FROM favorites WHERE user=? AND event=events.id) AS favorite
                    FROM events ORDER BY start""",(uid,))]
                by_id = {e["id"]:e for e in events}
                for p in db.execute("SELECT id,event FROM photos ORDER BY position"):
                    by_id[p["event"]]["photos"].append(p["id"])
                users = []
                if user and user["admin"]:
                    users = [dict(r) for r in db.execute("SELECT id,name,email,admin FROM users")]
                return self.json(dict(user=user,users=users,events=events,categories=CATEGORIES,
                                      first=not db.execute("SELECT 1 FROM users").fetchone()))
        self.send_error(404)

    def do_POST(self):
        try:
            host = self.headers.get("Host")
            if host != HOST or self.headers.get("Origin", "http://"+HOST)!="http://"+HOST or self.headers.get_content_type()!="application/json":
                raise Problem("Запрос отклонён.",403)
            length = int(self.headers.get("Content-Length","0"))
            if not 0<length<=21000000:
                raise Problem("Слишком большой объём данных.")
            data = json.loads(self.rfile.read(length))
            with closing(connect()) as db, db:
                db.execute("BEGIN IMMEDIATE")
                result = self.action(db,data,self.identify(db))
            self.json(result or {})
        except Problem as ex:
            self.json({"error":str(ex)},ex.code)
        except (ValueError,TypeError,AttributeError,OverflowError):
            self.json({"error":"Проверьте введённые данные."},400)
        except sqlite3.IntegrityError:
            self.json({"error":"Эта почта уже зарегистрирована или запись недоступна."},409)

    def action(self,db,data,user):
        route = self.path
        if route in ("/register","/login"):
            email = field(data,"email",150).casefold()
            secret = data.get("password","")
            if email.count("@")!=1 or " " in email or not 8<=len(secret)<=128:
                raise Problem("Введите почту и пароль от 8 до 128 символов.")
            if route=="/register":
                first = not db.execute("SELECT 1 FROM users").fetchone()
                uid = db.execute("INSERT INTO users(name,email,password,admin) VALUES (?,?,?,?)",
                    (field(data,"name",60),email,password(secret),int(first))).lastrowid
            else:
                row = db.execute("SELECT id,password FROM users WHERE email=?",(email,)).fetchone()
                if not row or not hmac.compare_digest(row["password"],password(secret,row["password"].split(":")[0])):
                    raise Problem("Неверная почта или пароль.",401)
                uid = row["id"]
            token = secrets.token_urlsafe(32)
            db.execute("DELETE FROM sessions WHERE token=? OR expires<=?",(self.token,time.time()))
            db.execute("INSERT INTO sessions VALUES (?,?,?)",(token,uid,int(time.time())+604800))
            self.cookie = f"mc_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800"
            return
        if route=="/logout":
            db.execute("DELETE FROM sessions WHERE token=?",(self.token,))
            self.cookie = "mc_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
            return
        if not user:
            raise Problem("Войдите в аккаунт.",401)
        uid = user["id"]
        if route=="/profile":
            db.execute("UPDATE users SET name=? WHERE id=?", (field(data,"name",60),uid))
            return
        key = data.get("id")
        if route=="/role" and user["admin"] and type(key) is int and key!=uid:
            db.execute("UPDATE users SET admin=1-admin WHERE id=?", (key,))
            return
        if route=="/save" and key is None:
            return save_event(db,data,user,None)
        event = db.execute("SELECT * FROM events WHERE id=?", (key,)).fetchone()
        if not event:
            raise Problem("Запись недоступна. Обновите страницу.",404)
        if route=="/favorite":
            query = "INSERT OR IGNORE INTO favorites(user,event) VALUES (?,?)" if data.get("on") else "DELETE FROM favorites WHERE user=? AND event=?"
            db.execute(query,(uid,key))
            return
        if not user["admin"] and uid!=event["owner"]:
            raise Problem("Недостаточно прав.",403)
        if data.get("version")!=event["version"]:
            raise Problem("Досье изменилось. Обновите страницу.",409)
        if route=="/save":
            return save_event(db,data,user,event)
        if route=="/delete":
            db.execute("DELETE FROM events WHERE id=?", (key,))
            return
        raise Problem("Действие недоступно.",403)


if __name__=="__main__":
    initialize()
    address = "127.0.0.1"
    if "--lan" in sys.argv:
        from ipaddress import IPv4Address, IPv4Network
        networks = [IPv4Network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")]
        addresses = [ip for ip in socket.gethostbyname_ex(socket.gethostname())[2]
                     if any(IPv4Address(ip) in net for net in networks)]
        if not addresses:
            sys.exit("Подключитесь к локальной сети и повторите запуск.")
        address = addresses[0]
        if len(addresses)>1:
            print("Локальные адреса:", ", ".join(addresses))
            address = input("Введите адрес компьютера в сети Wi-Fi: ").strip()
            if address not in addresses:
                sys.exit("Выберите адрес из списка.")
        HOST = f"{address}:{PORT}"
    url = "http://" + HOST
    try:
        server = ThreadingHTTPServer((address,PORT),Site)
    except OSError:
        print("Порт занят. Если MeetCloud уже запущен, откройте",url)
        raise SystemExit(1)
    print("MeetCloud",url,flush=True)
    if os.getenv("MEET_OPEN"):
        webbrowser.open(url)
    server.serve_forever()

