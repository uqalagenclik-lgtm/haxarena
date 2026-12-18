# HaxArena — 7/24 Bulut Yayın (Deploy) Rehberi

HaxArena tek bir Node.js + Express + Socket.io servisinden hem API/WebSocket hem de derlenmiş React istemcisini (`client/dist`) sunar. Bu sayede **Render**, **Railway** veya **Fly.io** üzerine dakikalar içinde tek servis olarak yayınlayabilirsiniz.

## 1. Render (Avrupa / Frankfurt — Düşük Ping) ile Hızlı Yayın
1. Bu proje klasörünü bir GitHub reposuna yükleyin.
2. [Render.com](https://render.com) üzerinde **New → Blueprint** seçin ve reponuzu bağlayın (`render.yaml` otomatik algılanır, Frankfurt bölgesi seçilidir).
3. Kalıcı veritabanı için ücretsiz bir **Supabase** veya **Neon** PostgreSQL veritabanı oluşturun:
   - `server/prisma/schema.prisma` içinde `provider = "sqlite"` satırını `provider = "postgresql"` yapın.
   - Render ortam değişkenlerinden `DATABASE_URL` değerini PostgreSQL bağlantı adresinizle değiştirin.
4. Deploy bittiğinde `https://haxarena-xxxx.onrender.com` adresiniz 7/24 aktif olur.

## 2. Docker ile Herhangi Bir Sunucuda Çalıştırma
```bash
docker build -t haxarena .
docker run -p 3001:3001 -e JWT_SECRET="guclu-bir-anahtar" haxarena
```
