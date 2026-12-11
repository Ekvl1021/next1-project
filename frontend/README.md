# EDURA frontend

Next.js + React сургалтын орчин. `app/` нь хуудас, `components/` нь харагдац/үйлдэл, `lib/` нь API/session/төрөл, `context/` нь хэрэглэгчийн төлөв. Хуваарийн цаг `../shared/class-periods.json` дотор.

```bash
cd /Users/macbookair/Documents/NEXT_1/my-app/frontend
npm install
npm run dev
```

Хаяг: http://localhost:3001. `.env.local` дахь API_URL болон NEXT_PUBLIC_API_URL нь локал backend-ийн http://localhost:3002 (Docker ашиглавал http://127.0.0.1:5000, Compose ашиглавал http://127.0.0.1:5001). Environment өөрчилбөл dev серверийг restart хийнэ.

Шалгалт: `npx tsc --noEmit`, `npm run build`. Vercel Root Directory нь `frontend`; root-ийн shared файлд build хандахыг зөвшөөрнө. MongoDB болон JWT нууц үгийг frontend environment-д нэмэхгүй.

Дэлгэрэнгүй: [төслийн README](../README.md), [backend README](../backend/README.md).


## Хичээлийн шууд шинэчлэлт

`components/CourseLiveUpdates.tsx` нь `joinCourse` илгээж, `courseUpdated` хүлээн авна.
Хичээлийн client component дотор ашиглах жишээ:

```tsx
<CourseLiveUpdates courseId={course.id} onUpdate={() => reloadCourse()} />
```

`NEXT_PUBLIC_SOCKET_URL` нь Socket.IO серверийн нийтэд нээлттэй хаяг.
Vercel-д `https://edura-backend-taupe.vercel.app`, локалд `http://localhost:3002`,
Docker-д `http://localhost:5001` ашиглана. Өгөөгүй бол `NEXT_PUBLIC_API_URL` ашиглана.
Тохиргоо өөрчилсний дараа frontend-ээ дахин build/deploy хийнэ.
Нууц түлхүүр оруулахгүй. Dashboard-ийн хичээлийн дэлгэрэнгүй эсвэл засах цонх нээгдэхэд зөвхөн тухайн хичээлийн өрөөнд нэгдэнэ. Цонх хаагдахад socket сална. Event ирэхэд API-аас жагсаалтаа дахин уншиж, нээлттэй дэлгэрэнгүйг шинэчлэн мэдэгдэл харуулна.
