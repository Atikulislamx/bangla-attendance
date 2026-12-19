# বাংলা বিভাগ Attendance System
### Islamia Government College (ইসলামিয়া সরকারি কলেজ) · Department of Bangla · Session 2025-26
### স্থাপিত ১৯২১ · সিরাজগঞ্জ · বিভাগীয় প্রধান: Tanjum Ara (admin panel থেকে update করা যায়)

Student self-registration + device binding + rotating QR/PIN + GPS geofence দিয়ে
proxy-proof class attendance web app. সম্পূর্ণ free: GitHub Pages (hosting) + Firebase (Auth + Firestore)।

## Features
- **Student:** নিজে register (নাম, roll, phone, email, password), device bind হয়ে যায় —
  অন্য device থেকে attendance দেওয়া যায় না; আজকের class list; QR scan বা PIN দিয়ে attendance;
  campus GPS geofence check; নিজের history + উপস্থিতির হার।
- **Admin (আপনি + teacher):** weekly routine (৭ দিন), daily class add/edit/cancel/holiday,
  প্রতি subject-এর সঙ্গে teacher-এর নাম যোগ করা, department head-এর নাম update,
  প্রতি class-এ rotating QR + PIN session (৪৫ সেকেন্ডে বদলায়), student management
  (delete, device reset, admin করা), report (মোট class/উপস্থিত/% , date filter, CSV/Excel export),
  campus location settings।
- **Anti-proxy:** device binding + বদলে যাওয়া QR/PIN + geofence + এক class-এ একবারই attendance।

## 📲 App Install (PWA) — Android + iPhone
এই web app-টি installable PWA: একই link থেকে Android ও iPhone দুটোতেই
home screen-এ app হিসেবে install হয়, আলাদা APK/App Store লাগে না।
- **Android (Chrome):** link খুলুন → “📲 App Install করুন” বাটন চাপুন
  (বা browser menu ⋮ → **Install app / Add to Home screen**)।
- **iPhone (Safari):** link খুলুন → **Share** বাটন → **Add to Home Screen** → Add।
- Install-এর পর home screen-এর icon থেকে app খুলবে; update দিলে auto update হবে।
- Student ও admin একই app ব্যবহার করবে — login অনুযায়ী panel বদলে যাবে।

## Demo Mode (Firebase ছাড়াই test)
Config না বসালে অ্যাপ Demo Mode-এ চলবে (data শুধু এই browser-এ)।
Demo admin: `admin@demo.local` / `admin123`

---

## Setup (একবারই, ~১০ মিনিট)

### 1. Firebase project তৈরি
1. https://console.firebase.google.com → **Add project** → নাম দিন (যেমন `bangla-attendance`) → Create
2. Project overview-তে **Web app** (`</>`) যোগ করুন → nickname দিন → Register
3. দেখানো `firebaseConfig` object-টা copy করুন

### 2. Config বসান
`js/firebase-config.js` ফাইলে `PASTE_...` মানগুলোর জায়গায় আপনার config-এর মান বসান।

### 3. Authentication চালু করুন
Firebase Console → **Authentication → Get started → Sign-in method → Email/Password → Enable → Save**

### 4. Firestore + Rules
1. **Firestore Database → Create database → Start in production mode** → location বেছে নিন
2. **Rules** tab-এ এই repo-র `firestore.rules` ফাইলের পুরো লেখা paste করে **Publish** করুন

### 5. প্রথম Admin (আপনি) তৈরি
1. Live অ্যাপে নিজের email দিয়ে **Student Registration** করুন
2. Firebase Console → Firestore → `users` collection → আপনার document খুলুন
3. `role` field-এর মান `student` থেকে **`admin`** করে দিন
4. অ্যাপে logout/login করলেই Admin Panel পাবেন। এরপর Students tab থেকে teacher-দেরও admin করা যাবে।

### 6. Campus location সেট
Admin Panel → **Settings** → campus-এ দাঁড়িয়ে “আমার বর্তমান location বসান” চাপুন →
radius ২০০–৩০০m রেখে Save। (বাসা থেকে করলে Google Maps থেকে college-এর lat/lng বসান।)

### 7. Routine সেট
Admin Panel → **Weekly Routine**-এ প্রতিদিনের class বসিয়ে Save করুন।
কোনো দিনের পরিবর্তন **Daily Classes** থেকে করুন।

## GitHub Pages Deploy
1. GitHub-এ নতুন public repository তৈরি করুন (যেমন `bangla-attendance`)
2. এই folder-এর সব file upload/push করুন
3. Repo **Settings → Pages → Deploy from a branch → main / (root) → Save**
4. কয়েক মিনিটে live: `https://<username>.github.io/bangla-attendance/`
   (custom domain থাকলে সেই domain-এর নিচে আসবে)
5. Firebase Console → Authentication → **Settings → Authorized domains**-এ আপনার
   Pages domain যোগ করুন (যেমন `username.github.io` বা custom domain)

## প্রতিদিনের ব্যবহার
1. Class শুরুর সময় teacher/admin অ্যাপে **Session/QR** tab থেকে আজকের class বেছে **Session Open**
2. QR code-টা classroom screen/projector-এ দেখান (PIN-ও দেখা যাবে)
3. Student-রা নিজের phone থেকে QR scan বা PIN দিয়ে attendance দেবে
4. Class শেষে **Session Close**; উপস্থিতির সংখ্যা live দেখা যাবে

## সীমাবদ্ধতা (সৎভাবে)
- GPS classroom-এর ভেতরে ২০–৫০m ভুল দেখাতে পারে — তাই radius বড় রাখুন; আসল সুরক্ষা rotating QR।
- Device binding browser-ভিত্তিক; phone বদলালে admin-কে **Device Reset** করতে হবে।
- Firebase free tier (Spark) এই আকারের department-এর জন্য যথেষ্ট।

## File structure
```
index.html            মূল page (student + admin UI)
manifest.webmanifest  PWA manifest (installable app)
sw.js                 service worker (app shell cache; Firebase API cache হয় না)
assets/logo.png       college logo
assets/icon-*.png     PWA app icon (192/512/maskable)
css/styles.css        design
js/app.js             পুরো app logic
js/firebase-config.js আপনার Firebase config এখানে
firestore.rules       Firestore security rules
```

---
Developed by [Atikul Islam Rabbi](https://atikulislam.me), Student, Department of Bangla,
Islamia Government College.
