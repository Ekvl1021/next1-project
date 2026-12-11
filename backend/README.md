# EDURA backend — Express ба MongoDB

Одоогийн frontend-ийн backend. Student, Course, Teacher, Room, Department болон сургалтын бусад мэдээллийг Mongoose/MongoDB-оос уншиж хадгална. Өмнөх JSON хувилбар нь үндсэн төслөөс тусдаа нөөцөд хадгалагдсан.

## Холболт ба ажиллуулах

| Үйлчилгээ | Утга |
|---|---|
| API | `http://localhost:3002` |
| Swagger | `http://localhost:3002/api-docs/` |
| Frontend origin | `http://localhost:3001` |
| MongoDB | `127.0.0.1:27017` |
| Database | `universityDb` |

Одоогийн компьютер дээр MongoDB нь Homebrew service:

```bash
brew services start mongodb-community
cd /Users/macbookair/Documents/NEXT_1/my-app/backend
npm start
```

Код өөрчлөх үед `npm run dev` нь Node watch горим ашиглана. Backend MongoDB-д амжилттай холбогдсоны дараа HTTP серверээ асаана. MongoDB аль хэдийн ажиллаж байвал дахин сервер асаахгүй. Хуучин 27018 сервер зогссон; одоогийн backend, Compass, mongosh бүгд 27017 ашиглана.

`npm run db:start` нь localhost портыг шалгаад, сервер байхгүй үед workspace-ийн хуучин `.local-mongodb/data` хавтсаас MongoDB асаах fallback helper юм. Энэ нь Homebrew-ийн одоогийн data directory биш тул одоогийн орчинд Homebrew service-ээ ашиглана. Homebrew config: `/opt/homebrew/etc/mongod.conf`, data: `/opt/homebrew/var/mongodb`.

## Орчны тохиргоо

Шинэ checkout дээр `npm install` ажиллуулж, `.env.example`-ээс `.env` үүсгэн бодит утгууд тохируулна. Байгаа `.env`-ийг дарж бичихгүй.

```dotenv
PORT=3002
JWT_SECRET=өөрийн-үүсгэсэн-урт-санамсаргүй-түлхүүр
JWT_EXPIRES_IN=1h
CORS_ORIGINS=http://localhost:3001
MONGODB_HOST=127.0.0.1
MONGODB_PORT=27017
MONGODB_DATABASE=universityDb
MONGODB_USERNAME=universityUser
MONGODB_PASSWORD=өөрийн-нууц-үг
MONGODB_AUTH_SOURCE=universityDb
```

`JWT_SECRET` дор хаяж 32 тэмдэгттэй байна; `openssl rand -hex 32` ашиглаж үүсгэж болно. Энэ нь MongoDB нууц үг биш. `.env` дахь `JWT_EXPIRES_IN` нь token-ийн хугацаа; өөрчилсний дараа backend restart хийж дахин login хийнэ.

`config/db.js` нь дээрх MongoDB талбаруудаас URI байгуулж, нууц үгийн тусгай тэмдэгтүүдийг encode хийнэ. `MONGODB_URI` байвал түүнд давуу эрх өгнө; тусдаа талбаруудаар тохируулж байгаа үед хуучин authentication-гүй URI үлдээхгүй.

## MongoDB-д нэвтрэх

Authentication идэвхтэй. Эдгээр нь сайтын admin/teacher/student данснаас тусдаа MongoDB хэрэглэгчид.

| Хэрэглэгч | Эрх | Локал нууц үг |
|---|---|---|
| `universityUser` | Зөвхөн `universityDb` дээр `readWrite` | `.env` → `MONGODB_PASSWORD` |
| `adminUser` | `admin` database дахь `root` | `.env.mongodb-admin` → `MONGODB_ADMIN_PASSWORD` |

Backend зөвхөн `universityUser` ашиглана. Нууц файлууд Git-д орохгүй, шинэ clone-д автоматаар ирэхгүй. Шинэ MongoDB сервер дээр эдгээр хэрэглэгчийг админ эрхтэйгээр тусад нь үүсгэж authentication идэвхжүүлэх шаардлагатай.

Энгийн Terminal дээр төслийн хэрэглэгчээр:

```bash
mongosh --host 127.0.0.1 --port 27017 --username universityUser --authenticationDatabase universityDb universityDb
```

Админаар:

```bash
mongosh --host 127.0.0.1 --port 27017 --username adminUser --authenticationDatabase admin
```

Нууц үгийг prompt дээр оруулна. Mongosh дотор:

```javascript
use universityDb
show collections
db.courses.findOne()
db.students.countDocuments()
```

Командуудыг нэг нэгээр нь ажиллуулна. `mongosh ...` нь энгийн Terminal команд; `universityDb>` prompt дотор дахин бичихгүй. `show collections` нь олон тоогоор бичигдэнэ.

Compass: Host `127.0.0.1`, Port `27017`, Authentication `Username/Password`, Username `universityUser`, Password `.env`-ээс, Authentication Database `universityDb`. Админ хэрэглэгчийн Authentication Database нь `admin`. Connection-ийн Name нь зөвхөн харагдах нэр; бодит порт General/URI дотор тохируулагдана.

## API ба эрх

`POST /api/auth/login` (мөн `/auth/login`) нь JWT буцаана. Нийтийн register 403; дансыг удирдлагын урсгалаар үүсгэнэ. Swagger-ийн Authorize талбарт token-ийг `Bearer` угтваргүй оруулна.

| API | Хандах эрх |
|---|---|
| `/api/students` | GET: admin/teacher; POST: admin; PUT/PATCH: admin/teacher; DELETE: admin |
| `/api/courses` | GET: нэвтэрсэн хэрэглэгч; POST/PUT/PATCH/DELETE: admin |
| `/api/teachers`, `/api/departments`, `/api/rooms` | GET: нэвтэрсэн хэрэглэгч; бичих/устгах: admin |
| `/api/course-selections` | Оюутны хүсэлт, админы батлах/татгалзах урсгал |
| `/api/academic` | Profile, schedule, roster, багшийн дүн |
| `/api/attendance` | Багшийн ирц |
| `/api/planner` | Хэрэглэгчийн хувийн төлөвлөгөө |
| `/api/assessments` | Багш, оюутны даалгавар/шалгалт |

Student, Course, Teacher, Department API-д `/students`, `/courses`, `/teachers`, `/departments` alias бий. Student жагсаалт нь `{success,data,pagination}`; хайлт `search`, pagination `page`, `limit` (хамгийн их 100). Student numeric `id` болон MongoDB `_id` нь тусдаа.

Student POST/PUT жишээ:

```json
{"code":"ST2026099","firstName":"Номин","lastName":"Бат","email":"nomin99@example.com"}
```

Validation/body/ID алдаа 400, token алдаа 401, эрх хүрэхгүй 403, олдохгүй 404, давхардсан unique талбар 409. CORS, request logger болон төвлөрсөн error handler ашиглана. `/api/demo-error` зориуд 500 буцаана. OpenAPI: `swagger/openapi.yaml`, JSON: `/api-docs/openapi.json`. Шинэ assessment API-ийн заавар дараагийн хэсэгт; Swagger бүх шинэ урсгалыг бүрэн жагсаасан гэж үзэхгүй.

## Даалгавар ба шалгалт

Одоогийн хялбарчилсан горимд бүх багш бүх ажлыг, бүх оюутны хариуг харна. Бүх оюутан хичээл сонголтын төлөвөөс үл хамааран бүх ажилд хариу илгээнэ. Оюутан өөрийн хариу болон хариуны файлыг л харна. Нийтэлсэн материалын файл бүх багш/оюутанд харагдана.

- `GET /api/assessments`: хичээлүүд, ажлууд, тухайн хэрэглэгчид харагдах хариунууд.
- `POST /api/assessments`: багш нийтэлнэ; `courseId`, `kind` (`assignment`/`exam`), `title`, `description`, ирээдүйн `dueAt`, optional `attachment`.
- `PUT /api/assessments/:id/submission`: оюутан `answer`, optional `attachment` илгээнэ. Хариу эсвэл файл шаардлагатай. Хугацаа дуусахаас өмнө өөрийн хариуг шинэчилж болно.
- `GET /api/assessments/:id/file`: нийтэлсэн материал; `?submission=ID` нэмбэл хариуны файл.

`attachment` нь `{name,data}`; `data` Base64. Файл тус бүр 5 MB хүртэл. Assessment хүсэлтийн JSON limit 8 MB, бусад API 32 KB. Жагсаалтад файлын агуулга ирэхгүй; татах API-аар уншина. Шалгалт нь файл/текст хариу авах хэлбэртэй, автомат оноолт байхгүй. Frontend 5 секунд тутам шинэчлэгдэнэ.

`node scripts/seed-assessments.js` нь багш бүрийн нэг хичээлд жишээ даалгавар/шалгалт, зааврын файл нэмнэ; давтан ажиллуулахад давхардуулахгүй.

## Хичээл сонголт, хуваарь, дүн, ирц

Хүсэлт `pending` → `approved`/`rejected`. Оюутны хуваарь зөвхөн баталгаажсан сонголтоос бүрдэнэ. Багш өөрийн хичээлийн баталгаажсан оюутанд дүн, ирц оруулна. Даалгавар/шалгалтын нээлттэй горим эдгээр эрхийг өөрчлөхгүй.

Пар: `../shared/class-periods.json`; 1-р пар 08:40–10:10, 2-р пар 10:20–11:50, 3-р пар 12:00–13:30, 4-р пар 13:40–15:10, 5-р пар 15:20–16:50. `Course.sessions` нь day (0=Даваа ... 6=Ням), start, end, room, kind хадгална. Админ хуваарь тохируулж, сервер багш/өрөө/оюутны давхцлыг шалгана. Багшийн Grade болон оюутны хувийн Planner GPA нь тусдаа хадгалалттай.

## Өгөгдөл, экспорт, migration

Collection-ууд: `students`, `teachers`, `rooms`, `departments`, `courses`, `users`, `courseselections`, `grades`, `attendances`, `planners`, `assessments`, `assessmentsubmissions`, `counters`.

`data/` дахь үндсэн JSON snapshot: students 39, teachers 12, rooms 10, departments 2, courses 40 (2026-11-27-ны экспорт). Энэ нь runtime database-ийн цаашдын өөрчлөлтөөр автоматаар шинэчлэгдэхгүй.

```bash
node scripts/export-data.js
```

Өмнөх JSON-ийг түр хавтсанд нөөцлөөд таван үндсэн файлыг MongoDB-оос шинэчилнэ. `data/users.json` болон CSV/import fixture-уудыг энэ команд өөрчлөхгүй. JSON экспорт нь database-ийн бүрэн backup биш.

Лабораторийн migration/import/backup helper-ууд `scripts/` дотор бий: `npm run migrate`, `npm run migration:report`, `npm run ids:clean`, `npm run lab:verify`, `npm run backup:verify`, `npm run departments:verify`. Import/seed/cleanup нь өгөгдөл өөрчилж болно. Backup/restore helper нь тусдаа database үүсгэх эрх шаарддаг; өдөр тутмын `universityUser` зөвхөн үндсэн database дээр эрхтэй тул эдгээрт админы/тусгай орчны холболт шаардлагатай. Хуучин тайлангийн database нэр, мөрийн тоо нь тухайн үеийн түүхэн үр дүн.

## Тест

Database-гүй парын тест:

```bash
node --test test/periods.test.js
```

Одоогийн `.env` холболт дээр түр нэртэй collection үүсгээд цэвэрлэдэг assessment integration тест:

```bash
node --test test/assessments.test.js
```

Бүрэн suite:

```bash
npm test
```

`test/api.test.js` нь `MONGODB_TEST_URI` (өгөхгүй бол 27017) ашиглан `lab8_api_test_*` тусдаа database үүсгэнэ. Authentication асаалттай орчинд тэр database-ийг үүсгэх/цэвэрлэх эрхтэй тестийн холболт заавал тохируулна. Үндсэн database-ийн `readWrite` хэрэглэгч хангалтгүй. Credential-ийг командын түүх эсвэл Git-д оруулахгүй. Бүрэн suite-ийг authentication өөрчилснөөс хойш дахин тэнцсэн гэж баримтжуулаагүй.

Өмнөх migration, performance, backup тайлангууд `reports/` болон `../frontend/reports/` дотор хадгалагдсан; эдгээр нь одоогийн dataset-ийн шинэ баталгаа биш.

## Docker-оор API ажиллуулах

`services/schedule.js` нь `../shared/` файлыг ашигладаг тул build context нь `my-app` байна. Dockerfile нь Node 22 Alpine, production dependency, root бус `node` хэрэглэгч, API-ийн 3002 портыг ашиглана. Нууц `.env` файлууд, node_modules болон локал өгөгдлийн хуулбар image-д орохгүй.

```bash
cd /Users/macbookair/Documents/NEXT_1/my-app
docker build -f backend/Dockerfile -t edura-api .
docker run -d --name edura-api --env-file backend/.env -e MONGODB_HOST=host.docker.internal -p 127.0.0.1:5000:3002 edura-api
```

Docker Desktop дээр `host.docker.internal` нь компьютерийн MongoDB-д холбогдох хаяг. Backend-ийн authentication болон database нэр `.env`-ээс хэвээр авна. Docker доторх API-г `http://127.0.0.1:5000`, Swagger-ийг `http://127.0.0.1:5000/api-docs/` хаягаар туршина. Локал 3002 портын API-тай давхцахгүй. Frontend-ийг контейнерт холбох бол `../frontend/.env.local` дахь API_URL болон NEXT_PUBLIC_API_URL-ийг `http://127.0.0.1:5000` болгон frontend-ээ restart хийнэ.

```bash
docker logs edura-api
docker stop edura-api
docker rm edura-api
```

`EXPOSE 3002` нь image-ийн портыг баримтжуулна; host-д нээх зураглал нь `-p 127.0.0.1:5000:3002`. Энэ контейнер MongoDB өөрөө үүсгэхгүй, компьютер дээрх MongoDB ажиллаж байх шаардлагатай.

Docker Desktop-ийн host холболтын тайлбар: https://docs.docker.com/desktop/features/networking/networking-how-tos/ . Энэ Mac дээр localhost:5000 нь өөр IPv6 үйлчилгээ рүү очиж болох тул Docker-ийн хаягийг `127.0.0.1:5000` гэж ашиглана.

## Docker Compose — тусдаа MongoDB ба API

`../compose.yaml` нь MongoDB 8 болон backend-ийг хамт ажиллуулна. `mongodb` service нэрээр API дотроос холбогдоно. MongoDB host порт нийтлэхгүй. Root админы credential зөвхөн MongoDB-д, хязгаарлагдсан `readWrite` credential backend-д дамжина. MongoDB-ийн authenticated healthcheck амжилттай болсны дараа backend асна.

`my-app` дотроос (нууц утгуудыг логт хэвлэдэг `docker compose config`-ийг `--quiet`-гүй ажиллуулахгүй):

```bash
docker compose --env-file backend/.env --env-file backend/.env.mongodb-admin config --quiet
docker compose --env-file backend/.env --env-file backend/.env.mongodb-admin up -d --build
```

API: `http://127.0.0.1:5001`, Swagger: `http://127.0.0.1:5001/api-docs/`. 5000 дээрх `edura-api`-тай давхцахгүй. Docker Desktop дээр `edura` бүлэгт хоёр service харагдана.

Энэ нь шинэ `edura_mongo_data` volume дахь тусдаа database. Компьютерийн 27017 дээрх 40 хичээл, хэрэглэгч болон бусад өгөгдөл автоматаар шилжихгүй. Шинэ volume-д зөвхөн MongoDB хэрэглэгчид үүснэ; сайтын demo данс/өгөгдөлгүй тул login хийхээс өмнө seed эсвэл өгөгдлийн migration тусад нь шаардлагатай. Одоогийн dataset ашиглах бол дээрх ганц backend контейнерийн host.docker.internal хувилбарыг хэрэглэнэ.

```bash
docker compose logs --tail=50
docker compose down
```

`down` хийсэн ч named volume-ийн өгөгдөл хадгалагдана. Анхны хэрэглэгч үүсгэх script зөвхөн хоосон volume дээр ажиллана; env дэх password өөрчлөх нь байгаа MongoDB хэрэглэгчийн password-ийг өөрөө өөрчлөхгүй.

Эх сурвалж: [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/), [MongoDB official image](https://hub.docker.com/_/mongo/).

Одоогийн компьютерийн `my-app/.env` нь Compose-д шаардлагатай JWT, database болон admin credential-ийн локал хуулбартай (Git-д орохгүй). Иймээс `my-app` дотроос `docker compose up -d --build`, `docker compose ps`, `docker compose logs` гэж шууд ажиллуулж болно. Backend/admin эх файлын нууц үгийг өөрчилбөл Compose-ийн `.env` хуулбарыг мөн шинэчилнэ; эсвэл дээрх хоёр `--env-file` сонголттой командыг ашиглана. Шинэ clone-д `.env` автоматаар ирэхгүй.

### Контейнерийн startup ба хадгалалт

Express `0.0.0.0` дээр listen хийнэ. Compose MongoDB-ийн authenticated healthcheck болон `service_healthy` dependency ашиглана. Backend эхлэхдээ MongoDB холболтыг анхдагчаар 5 удаа, оролдлого хооронд 2000ms хүлээж давтана (`MONGODB_CONNECT_ATTEMPTS`, `MONGODB_RETRY_DELAY_MS`). Authentication алдаа шууд зогсоно; бусад алдаа retry дуусвал процесс exit code 1 өгнө. MongoDB driver нь тогтсон холболтын дараах дахин холболтыг удирдана. Compose MongoDB порт host руу нээлтгүй, өгөгдөл named volume-д хадгалагдана. `docker compose down` volume-ийг хадгална; өгөгдөл хадгалахдаа `down -v` ашиглахгүй.

### Лаборатори №9 — Docker шалгалт (2026-11-27)

`backend/Dockerfile`, `backend/.dockerignore`, root context-д зориулсан `backend/Dockerfile.dockerignore`, `compose.yaml` бэлэн. Compose backend-ийн image нэр `university-api:latest`; MongoDB нь `mongo:8`. `docker compose up -d --build` командаар build/асаана.

Контейнерүүдийг `docker compose down` → `docker compose up -d` хийж дахин үүсгэсний дараа 13 collection-ийн document тоо болон бүх document-ийн SHA-256 хээ өмнөхтэй ижил байсныг баталгаажуулсан. Нотолгоо: локал `reports/docker-lab9-before.json`, `reports/docker-lab9-after.json`. JWT-тай `GET /api/students?limit=100` HTTP 200, 38 оюутан; Swagger HTTP 200. `docker compose ps` дээр MongoDB healthy, backend running. Volume устгаагүй.

## HTTPS public API гаргах төлөвлөгөө

Одоогийн төлөв: локал API болон Docker API ажиллана; public HTTPS API хараахан үүсгээгүй. Production frontend domain хараахан тохируулаагүй. Доорх жишээ хаягуудыг бодит хаягаар сольж хэрэглэнэ.

1. AWS сургалтын account/region, боломжтой үйлчилгээ болон зардлын хүрээг баталгаажуулна. AWS EC2 дээр Docker backend ажиллуулах, domain болон HTTPS reverse proxy тохируулах хувилбараар бэлтгэнэ. Docker image-ийг серверийн CPU architecture-д тааруулан build хийнэ.
2. MongoDB Atlas дээр universityDb database, зөвхөн readWrite эрхтэй application user үүсгэнэ. Одоогийн өгөгдлийг backup авч cloud руу шилжүүлнэ. Atlas network access-д backend серверийн зөвшөөрсөн outbound IP-г нэмнэ; MongoDB-г нийтэд нууц үггүй нээхгүй. Backend-д Atlas-аас өгсөн MONGODB_URI-г тохируулна.
3. Backend image-ийг private registry-д хадгалж сервер дээр ажиллуулна. JWT_SECRET болон MONGODB_URI-г серверийн нууц environment/secret storage-д өгнө; Dockerfile, Compose, GitHub болон frontend bundle-д нууц утгыг бичихгүй.
4. Domain-ийн DNS-г серверт холбож reverse proxy дээр хүчинтэй TLS certificate тохируулна. Гаднаас 443 портын HTTPS хүсэлтийг backend-ийн 3002 порт руу дамжуулна. Database болон backend-ийн дотоод портыг нийтэд шууд нээхгүй.
5. Vercel frontend-ийн бодит origin-ийг backend CORS_ORIGINS-д өгнө: жишээ `https://your-project.vercel.app`. Эхлээд локал туршилттай зэрэг ашиглах бол `http://localhost:3001,https://your-project.vercel.app` гэж таслалаар тусгаарлаж болно. Slash/path нэмэхгүй; preview domain бүрийг шаардлагатай үед тусад нь зөвшөөрнө. Тохиргоо өөрчлөгдвөл backend/container-ийг дахин үүсгэж ачаална.
6. Vercel Root Directory: frontend. API_URL болон NEXT_PUBLIC_API_URL-д бодит public HTTPS backend base URL өгч frontend-ийг rebuild/redeploy хийнэ. Localhost болон host.docker.internal нь public backend URL биш. NEXT_PUBLIC_ утга browser-т харагддаг тул зөвхөн API хаяг өгнө.
7. Public HTTPS Swagger, login, JWT-тай Student API, allowed/disallowed CORS origin, оюутны файл upload/download болон дахин асаахад хадгалалт хэвээр байгааг шалгана. Эдгээр шалгалт дуусахаас өмнө deployment бэлэн гэж үзэхгүй.

Atlas холболтын шаардлага: https://www.mongodb.com/docs/atlas/driver-connection/ . Production CORS origin-ийг бодитоор зөвшөөрөхөд frontend-ийн яг URL хэрэгтэй; одоогийн локал CORS зөвшөөрлийг жишээ domain-аар солихгүй.
uuuuuuuu

## Socket.IO холболт

REST API болон Socket.IO нь нэг HTTP сервер, ижил PORT ашиглана (локал 3002, Docker 5001).
CORS зөвшөөрлийг `CORS_ORIGINS`-оос, байхгүй бол `FRONTEND_URL`-аас авна.
`joinCourse` үйл явдалд хичээлийн дугаар илгээхэд `course-<дугаар>` өрөөнд нэгдэнэ.
Controller дотроос `req.app.get("io").to(`course-${courseId}`).emit("courseUpdated", data)` гэж мэдэгдэл илгээнэ.
Өрөөнд нэгдэх нь одоогоор лабораторийн жишээ; нууц мэдээлэл түгээхийн өмнө хэрэглэгчийн эрх, хичээлд хамаарах эсэхийг шалгах хэрэгтэй.

Vercel-д `app.js` нь Express handler биш, Socket.IO-той HTTP серверийг export хийнэ.
Клиент нь WebSocket холболтоор EDURA-ийн нэвтрэх токеноо дамжуулна. Өөр Vercel instance-д
хадгалсан өөрчлөлтийг холбогдсон course room-уудын `updatedAt` утгыг MongoDB-оос
1.5 секунд тутам уншиж мэдэгдэнэ. Room байхгүй үед уншихгүй. Локал серверт
өөрчлөлтийг хадгалсны дараа шууд илгээх хуучин ажиллагаа хэвээр.
Клиент `transports: ["websocket"]` ашиглана;
дахин холбогдоход `joinCourse`-ийг дахин илгээнэ. Олон серверийн хооронд өрөөний мэдэгдэл дамжуулахад shared adapter шаардлагатай.


## Лаборатори B: Unit Testing ба Mocking

`services/courseService.js` доторх `registerStudent(repository, courseId, studentId)`
нь MongoDB болон сервер импортлохгүй; repository-г параметрээр авна.
`services/courseService.test.js` нь `jest.fn()` ашиглан repository-ийн хариуг дуурайлгана.
Энэ нь тусдаа unit жишээ бөгөөд одоогийн хичээл сонголтын зөвшөөрлийн API-г өөрчлөхгүй.

Backend хавтаснаас:

```bash
npm test
npm run test:coverage
npm run test:watch
```

Jest тохиргоо нь `services/**/*.test.js` тестүүдийг ажиллуулна.
Өмнөх `node:test` тестүүдийг `npm run test:node`-оор тусад нь ажиллуулна (MongoDB шаардлагатай).

Unit жишээний repository нь `findById()`-аар `{ id, status, students: [studentId, ...] }` буцаана. Service нь `students` жагсаалтаар давхар бүртгэлийг шалгана. Бодит repository хэрэгжүүлэхдээ зэрэг ирэх хүсэлтүүдийн давхардлыг database-ийн unique constraint эсвэл atomic update-аар мөн хамгаална.


## Лаборатори C: Integration ба real-time тест

`app.js` нь Express app болон HTTP/Socket.IO серверийг тохируулж экспортлоно;
импортлоход listen эсвэл database холболт хийхгүй. `server.js` нь хэвийн startup,
MongoDB холболт болон `server.listen()`-ийг хариуцна. Vercel HTTP server export хэвээр.

### Автоматаар тусдаа түр MongoDB асааж шалгах

Backend хавтаснаас:

```bash
npm run test:integration:local
```

Runner нь сул порт, түр data directory ашиглан локал `mongod` ажиллуулна.
`university_test` санг seed хийгээд Supertest болон жинхэнэ Socket.IO клиентүүдээр
шалгана. Төгсөхөд client/server, MongoDB процессуудыг хааж түр хавтсыг устгана.
`mongod` нь PATH-д байх эсвэл `MONGOD_BINARY`-аар executable зам өгсөн байна.
Энэ компьютерийн `.local-tools/bin/mongod`-ийг мөн автоматаар олно.

### Өөрийн локал тестийн MongoDB ашиглах

```bash
cp .env.test.example .env.test
# .env.test дотор MONGODB_TEST_URI-г локал тестийн серверийн порттой тааруулна.
npm run test:integration
```

Зөвхөн loopback хаягтай, `university_test` нэртэй database зөвшөөрнө.
Production `universityDb`, Atlas URI болон гаднын hostname-ийг холбогдохоос өмнө
хориглоно. `.env.test` Git-д орохгүй. Энэ сангийн Course/User/CourseSelection
тестийн өгөгдлийг тест бүрийн өмнө болон эцэст цэвэрлэнэ; хувийн дата бүү хадгал.

Шалгалтууд:

- JWT-тай хичээлийн жагсаалт, login, буруу/хугацаа дууссан token.
- PATCH → бодит MongoDB хадгалалт → дараагийн GET.
- Validation болон student эрхийн хязгаарлалт.
- Socket холболт, joinCourse, ижил room-ийн хоёр клиент, өөр room-ийн тусгаарлалт.
- Алдаатай update event үүсгэхгүй; disconnect хийсний дараа room/connection үлдэхгүй.
- `/api/course-selections` руу нэг оюутны зэрэгцээ 10 хүсэлт: нэг document, нэг ID.
  API давтагдсан хүсэлтэд нэг ижил сонголтыг 201-ээр буцаадаг. Compound unique index
  (`studentId`, `courseId`) бодитоор давхар insert-ийг MongoDB 11000 алдаагаар хориглоно.

Jest дотор MongoDB driver runtime илрүүлэлтийн нийцлийг `runtimeAdapters.os`-оор
тохируулсан: https://jira.mongodb.org/browse/NODE-7832 . Энэ нь database mock биш.


## Лаборатори D: AI туслах

Сайтын `/assistant` хэсэг нь authenticated `POST /api/ai/ask` endpoint ашиглана.
Body: `{ "courseId": "42", "task": "summary", "question": "Мэдээллийг хураангуйл" }`.
| Үйлдэл | Хэн ашиглах | Оруулах мэдээлэл |
| --- | --- | --- |
| `question` | Оюутан, багш, админ | Хичээлтэй холбоотой асуулт |
| `summary` | Оюутан, багш, админ | Хураангуйлах материал эсвэл сонгосон хичээлийг товчлох хүсэлт |
| `quiz` | Оюутан, багш, админ | Тестийн асуулт гаргах эх материал. Оюутан давтлага, багш ноорог гаргана. |
| `translate` | Оюутан, багш, админ | Монгол хэл рүү орчуулах англи эх |
| `recommend` | Оюутан, багш, админ | Сурах сэдэв, түвшин эсвэл ямар материал хэрэгтэйг бичнэ. |
| `lessonPlan` | Багш, админ | Хичээлийн сэдэв, хугацаа, зорилго |
| `description`, `objectives` | Оюутан, багш, админ | Тайлбар эсвэл суралцах зорилгын хүсэлт |
| `ideas` | Багш, админ | Даалгаврын санаа боловсруулах сэдэв |

Багш зөвхөн өөрийн хичээлээ сонгоно. Браузер нь хүсэлтийг EDURA-ийн серверт илгээнэ. Сервер нь OpenAI Responses API руу дамжуулж, хариуг EDURA-д буцаана. Энд бичсэн асуулт хэрэглэгчийн ChatGPT чат руу очихгүй.

Backend-ийн `.env` эсвэл Vercel → edura-backend → Environment Variables:

```dotenv
OPENAI_API_KEY=өөрийн-түлхүүр
OPENAI_MODEL=өөрийн-ашиглах-боломжтой-model-id
CORS_ORIGINS=https://next1-project.vercel.app
```

Локал frontend 3001 тул `CORS_ORIGINS=http://localhost:3001` ашиглана.
`FRONTEND_URL` нь CORS-ийн нэмэлт alias; `CORS_ORIGINS` байвал түүнийг түрүүлж ашиглана.
Түлхүүр/model-ийг жишээ утгаар нь бүү үлдээ. `.env` Git-д орохгүй;
`NEXT_PUBLIC_OPENAI_API_KEY` үүсгэхгүй. API key нь frontend рүү очихгүй.
Тохиргоо шинэчилсний дараа локал backend-ээ зогсоож `npm start`-аар дахин асаана. Байршуулсан сайтад backend төслөө дахин байршуулна. API түлхүүрийг чат, зураг, GitHub-д хуваалцахгүй.

Service нь OpenAI Responses API ашиглана, 20 секунд timeout, автомат retry-гүй,
асуулт 2000 тэмдэгт, үйлдлээс хамаарч хариулт 500–2000 token хүртэл болон `store: false` тохиргоотой. Асуулт болон шаардлагатай үед зөвшөөрсөн хичээлийн мэдээлэл дамжина. Орчуулга, тестийн горимд зөвхөн оруулсан эх материалыг дамжуулна. Оюутны дүн, нууц үг, хэрэглэгчийн бүртгэлийг систем автоматаар дамжуулахгүй. Хувийн мэдээлэл бичиж, хуулж оруулахгүй.
AI-д database write tool эсвэл controller ажиллуулах боломж өгөөгүй.
AI-ийн текстийг UI plain text хэлбэрээр харуулна. Хариуг database-д автоматаар хадгалахгүй.

`services/aiService.test.js` нь provider-ийг mock хийж auth, validation, эрх,
тохиргоо дутуу, timeout/quota, алдаанд түлхүүр задрахгүй байхыг шалгана.
`npm test` нь жинхэнэ OpenAI хүсэлт явуулахгүй, төлбөр үүсгэхгүй.

Нэг хэрэглэгч нэг минутанд 5 хүсэлт илгээнэ; хэтэрвэл 429 болон `Retry-After` буцаана.
Энэ лабораторийн limiter процессын санах ойд ажиллана. Олон Vercel instance-ийн
нийт квотод Redis зэрэг shared atomic store шаардлагатай.
Хариуны `usage` нь input/output/total token тоог агуулна. Log-д зөвхөн хэрэглэгчийн id,
model болон token тоог бүртгэнэ; асуулт, API key бичихгүй.
