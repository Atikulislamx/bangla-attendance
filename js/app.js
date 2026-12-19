import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// ---------- PWA: service worker + install prompt ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.querySelector("#installBtn")?.classList.remove("hidden");
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  document.querySelector("#installBtn")?.classList.add("hidden");
});
async function handleInstallClick() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => {});
    deferredInstallPrompt = null;
    document.querySelector("#installBtn")?.classList.add("hidden");
  } else {
    alert("App install করতে:\n• Android (Chrome): browser menu (⋮) → “Install app” / “Add to Home screen”\n• iPhone (Safari): Share বাটন → “Add to Home Screen”");
  }
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const DAYS = ["রবিবার","সোমবার","মঙ্গলবার","বুধবার","বৃহস্পতিবার","শুক্রবার","শনিবার"];
const uid = () => Math.random().toString(36).slice(2,10) + Date.now().toString(36);
const todayStr = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; // local date (Asia/Dhaka), not UTC
const esc = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function msg(el, text, ok=false){ el.textContent=text; el.className="msg "+(ok?"ok":"err"); }
async function sha(text){ const b=await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""); }

// ---------- Device binding ----------
function deviceId(){
  let id = localStorage.getItem("att_device_id");
  if(!id){ id = uid()+uid(); localStorage.setItem("att_device_id", id); }
  return id;
}
async function deviceFingerprint(){
  const raw = [navigator.userAgent, screen.width+"x"+screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language].join("|");
  return (await sha(raw)).slice(0,24);
}

// ---------- Storage layer (Firestore or localStorage demo) ----------
let fb = null; // {auth, db, fns}
async function initFirebase(){
  if(!isFirebaseConfigured) return false;
  const [{initializeApp},{getAuth},{getFirestore,collection,doc,getDoc,getDocs,setDoc,deleteDoc,query,where,onSnapshot}] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js")
  ]);
  const app = initializeApp(firebaseConfig);
  fb = { auth:getAuth(app), db:getFirestore(app), collection,doc,getDoc,getDocs,setDoc,deleteDoc,query,where,onSnapshot };
  return true;
}
const demoKey = (c)=>"att_demo_"+c;
function demoAll(c){ try{return JSON.parse(localStorage.getItem(demoKey(c))||"[]")}catch{return[]} }
function demoSave(c,rows){ localStorage.setItem(demoKey(c), JSON.stringify(rows)); }
async function dbAll(c){
  if(!fb) return demoAll(c);
  const snap = await fb.getDocs(fb.collection(fb.db,c));
  return snap.docs.map(d=>({id:d.id,...d.data()}));
}
async function dbGet(c,id){
  if(!fb) return demoAll(c).find(r=>r.id===id)||null;
  const s = await fb.getDoc(fb.doc(fb.db,c,id));
  return s.exists()?{id:s.id,...s.data()}:null;
}
async function dbSet(c,id,data){
  if(!fb){ const rows=demoAll(c); const i=rows.findIndex(r=>r.id===id); const row={id,...data}; i>=0?rows[i]=row:rows.push(row); demoSave(c,rows); return row; }
  await fb.setDoc(fb.doc(fb.db,c,id), data, {merge:true}); return {id,...data};
}
async function dbDelete(c,id){
  if(!fb){ demoSave(c, demoAll(c).filter(r=>r.id!==id)); return; }
  await fb.deleteDoc(fb.doc(fb.db,c,id));
}

// Seed demo admin
async function seedDemo(){
  if(fb) return;
  const users = demoAll("users");
  if(!users.find(u=>u.email==="admin@demo.local")){
    users.push({id:"demo-admin",name:"Demo Admin",roll:"-",phone:"-",email:"admin@demo.local",passHash:await sha("admin123"),role:"admin",deviceId:"",createdAt:Date.now()});
    demoSave("users",users);
  }
  if(!demoAll("settings").length) demoSave("settings",[{id:"main",lat:0,lng:0,radius:300,deptHead:"Tanjum Ara"}]);
  if(!demoAll("routine").length){
    const mk=(subject,s,e,teacher="")=>({id:uid(),subject,teacher,start:s,end:e});
    demoSave("routine",[{id:"weekly",days:{0:[mk("বাংলা সাহিত্যের ইতিহাস","10:00","10:45","Tanjum Ara"),mk("বাংলা কবিতা","10:45","11:30")],1:[mk("বাংলা গদ্য","10:00","10:45")],2:[mk("বাংলা উপন্যাস","10:00","10:45"),mk("বাংলা নাটক","10:45","11:30")],3:[mk("ভাষাতত্ত্ব","10:00","10:45")],4:[mk("বাংলা প্রবন্ধ","10:00","10:45")],5:[],6:[]}}]);
  }
}

// ---------- State ----------
let me = null;           // current user doc
let settings = {lat:0,lng:0,radius:300,deptHead:"Tanjum Ara"};
let activeSession = null; // admin session being displayed
let sessionTimer = null;
let scanner = null;

async function loadSettings(){
  const saved = await dbGet("settings","main");
  if (saved) settings = {...settings, ...saved};
  renderDeptHead();
}
function renderDeptHead(){
  const name = (settings.deptHead || "Tanjum Ara").trim() || "Tanjum Ara";
  $$(".deptHeadName").forEach(el => el.textContent = name);
  const input = $("#setDeptHead"); if (input && document.activeElement !== input) input.value = name;
}

// ---------- Classes for a date ----------
async function classesForDate(dateStr){
  const override = await dbGet("dailyClasses", dateStr);
  if(override) return override.holiday ? [] : (override.classes||[]);
  const routine = await dbGet("routine","weekly");
  const day = new Date(dateStr+"T12:00:00").getDay();
  return (routine?.days?.[day] || []).map(c=>({...c}));
}
const classKey = (dateStr,c)=> `${dateStr}_${c.id}`;

// ---------- Auth ----------
async function register(name,roll,phone,email,password){
  const dev = deviceId(), fp = await deviceFingerprint();
  if(fb){
    const {createUserWithEmailAndPassword} = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
    const cred = await createUserWithEmailAndPassword(fb.auth,email,password);
    const user = {name,roll,phone,email,role:"student",deviceId:dev,fingerprint:fp,createdAt:Date.now()};
    await dbSet("users",cred.user.uid,user);
    return {id:cred.user.uid,...user};
  }
  const users = demoAll("users");
  if(users.find(u=>u.email===email)) throw new Error("এই email দিয়ে আগেই account আছে।");
  if(users.find(u=>u.roll===roll && u.role==="student")) throw new Error("এই roll দিয়ে আগেই registration হয়েছে।");
  const user = {id:uid(),name,roll,phone,email,passHash:await sha(password),role:"student",deviceId:dev,fingerprint:fp,createdAt:Date.now()};
  users.push(user); demoSave("users",users);
  return user;
}
async function login(email,password){
  if(fb){
    const {signInWithEmailAndPassword} = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
    const cred = await signInWithEmailAndPassword(fb.auth,email,password);
    const user = await dbGet("users",cred.user.uid);
    if(!user) throw new Error("User profile পাওয়া যায়নি। Admin-এর সঙ্গে যোগাযোগ করুন।");
    return user;
  }
  const user = demoAll("users").find(u=>u.email===email);
  if(!user || user.passHash !== await sha(password)) throw new Error("Email বা password ভুল।");
  return user;
}
async function logout(){
  if(fb){ const {signOut}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"); await signOut(fb.auth); }
  localStorage.removeItem("att_session"); location.reload();
}

// ---------- Geolocation ----------
function getLocation(){
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation) return reject(new Error("এই device-এ location সাপোর্ট নেই।"));
    navigator.geolocation.getCurrentPosition(
      p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}),
      ()=>reject(new Error("Location পাওয়া যায়নি। GPS/location permission চালু করে আবার চেষ্টা করুন — campus-এর ভেতরে থেকে attendance দিতে হবে।")),
      {enableHighAccuracy:true,timeout:15000,maximumAge:30000});
  });
}
function distanceM(a,b){
  const R=6371000, rad=x=>x*Math.PI/180;
  const dLat=rad(b.lat-a.lat), dLng=rad(b.lng-a.lng);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}

// ---------- Attendance ----------
async function findOpenSessionByPinOrToken(pin, token){
  const sessions = await dbAll("sessions");
  const now = Date.now();
  return sessions.find(s=>s.open && s.expiresAt>now && (token ? s.token===token : s.pin===pin)) || null;
}
async function giveAttendance({pin=null, token=null, sessionId=null}){
  if(me.role!=="student") throw new Error("শুধু student-রাই attendance দিতে পারবে।");
  // device binding
  if(me.deviceId && me.deviceId!==deviceId())
    throw new Error("এই device থেকে attendance দেওয়া যাবে না। Registration-এর device ব্যবহার করুন, অথবা admin-কে device reset করতে বলুন।");
  if(!me.deviceId){ me.deviceId=deviceId(); me.fingerprint=await deviceFingerprint(); await dbSet("users",me.id,{deviceId:me.deviceId,fingerprint:me.fingerprint}); }
  // session
  let session=null;
  if(sessionId){ session=await dbGet("sessions",sessionId); if(session && (session.token!==token || !session.open || session.expiresAt<Date.now())) session=null; }
  else session = await findOpenSessionByPinOrToken(pin,token);
  if(!session) throw new Error("সঠিক/চলমান session পাওয়া যায়নি। QR/PIN বদলে গেছে — classroom screen-এর নতুন QR scan করুন।");
  // geofence
  await loadSettings();
  let loc=null;
  if(settings.lat && settings.lng){
    loc = await getLocation();
    const d = distanceM(loc,{lat:+settings.lat,lng:+settings.lng});
    if(d > (+settings.radius||300))
      throw new Error(`আপনি campus এলাকার বাইরে আছেন (প্রায় ${Math.round(d)}m দূরে)। Classroom/campus-এর ভেতর থেকে attendance দিন।`);
  } else {
    try{ loc = await getLocation(); }catch(e){ throw e; } // location still required
  }
  const attId = `${session.classKey}_${me.id}`;
  const existing = await dbGet("attendance",attId);
  if(existing) throw new Error("এই class-এ আপনার attendance আগেই দেওয়া হয়েছে।");
  await dbSet("attendance",attId,{
    classKey:session.classKey, date:session.date, subject:session.subject, teacher:session.teacher||"",
    studentId:me.id, studentName:me.name, roll:me.roll,
    lat:loc?.lat||null, lng:loc?.lng||null, deviceId:deviceId(), createdAt:Date.now()
  });
  return session;
}

// ---------- Student UI ----------
async function renderStudent(){
  $("#todayLabel").textContent = `— ${DAYS[new Date().getDay()]}, ${todayStr()}`;
  const classes = await classesForDate(todayStr());
  const myAtt = (await dbAll("attendance")).filter(a=>a.studentId===me.id);
  const presentKeys = new Set(myAtt.map(a=>a.classKey));
  const sessions = await dbAll("sessions");
  $("#todayClasses").innerHTML = classes.length ? classes.map(c=>{
    const key=classKey(todayStr(),c);
    const open=sessions.find(s=>s.classKey===key&&s.open&&s.expiresAt>Date.now());
    const pill = presentKeys.has(key)?'<span class="pill present">✓ Present</span>'
      : open?'<span class="pill open">Session চলছে</span>':'<span class="pill upcoming">অপেক্ষমাণ</span>';
    return `<div class="class-item"><div><div class="time">${esc(c.start)}–${esc(c.end)}</div><div>${esc(c.subject)}</div>${c.teacher?`<div class="teacher">👤 ${esc(c.teacher)}</div>`:""}</div>${pill}</div>`;
  }).join("") : '<p class="hint">আজ কোনো class নেই।</p>';
  // stats: classes from registration date to today
  const total = await countClassesBetween(new Date(me.createdAt||Date.now()).toISOString().slice(0,10), todayStr());
  const present = myAtt.length;
  const pct = total? Math.round(present/total*100):0;
  $("#myStats").innerHTML = `
    <div class="stat"><b>${total}</b>মোট Class</div>
    <div class="stat"><b>${present}</b>উপস্থিত</div>
    <div class="stat"><b>${pct}%</b>উপস্থিতির হার</div>`;
  $("#myHistory").innerHTML = myAtt.sort((a,b)=>b.createdAt-a.createdAt).slice(0,30).map(a=>
    `<div class="class-item"><div><strong>${esc(a.subject)}</strong>${a.teacher?`<div class="teacher">👤 ${esc(a.teacher)}</div>`:""}<div class="muted">${esc(a.date)}</div></div><span class="pill present">✓ Present</span></div>`).join("")
    || '<p class="hint">এখনো কোনো attendance নেই।</p>';
}
async function countClassesBetween(from,to){
  let n=0; const d=new Date(from+"T12:00:00"), end=new Date(to+"T12:00:00");
  while(d<=end){ n += (await classesForDate(todayStr(d))).length; d.setDate(d.getDate()+1); }
  return n;
}
async function startScanner(){
  $("#qrReader").classList.remove("hidden"); $("#stopScanBtn").classList.remove("hidden");
  scanner = new Html5Qrcode("qrReader");
  await scanner.start({facingMode:"environment"},{fps:10,qrbox:240}, async (text)=>{
    await stopScanner();
    try{
      const data=JSON.parse(text);
      const s=await giveAttendance({token:data.token,sessionId:data.sessionId});
      msg($("#attendMsg"),`✅ Attendance সফল: ${s.subject}`,true); renderStudent();
    }catch(e){ msg($("#attendMsg"),"❌ "+e.message); }
  }, ()=>{});
}
async function stopScanner(){ if(scanner){ try{await scanner.stop();}catch{} scanner=null; } $("#qrReader").classList.add("hidden"); $("#stopScanBtn").classList.add("hidden"); }

// ---------- Admin: session ----------
async function refreshSessionClasses(){
  const date=$("#sessionDate").value||todayStr();
  try{
    const classes=await classesForDate(date);
    $("#sessionClass").innerHTML = classes.map(c=>`<option value="${esc(c.id)}">${esc(c.start)}–${esc(c.end)} · ${esc(c.subject)}${c.teacher?` · ${esc(c.teacher)}`:""}</option>`).join("")
      || '<option value="">এই দিনে কোনো class নেই</option>';
    $("#sessionEmpty").classList.toggle("hidden", classes.length>0);
    $("#openSessionBtn").disabled = !classes.length;
  }catch(e){ msg($("#sessionMsg"),"❌ Class list load হয়নি: "+e.message+" — internet check করে page refresh করুন।"); }
}
function gotoAdminTab(name){
  const t=$(`[data-admin-tab="${name}"]`); if(t) t.click();
}
function newTokenPin(){ return {token:uid()+uid(), pin:String(Math.floor(100000+Math.random()*900000))}; }
async function rotateSession(){
  if(!activeSession) return;
  const {token,pin}=newTokenPin();
  activeSession={...activeSession,token,pin,expiresAt:Date.now()+50000,open:true};
  await dbSet("sessions",activeSession.id,activeSession);
  $("#sessionPin").textContent=pin;
  const box=$("#sessionQr"); box.innerHTML="";
  if(window.QRCode) new QRCode(box,{text:JSON.stringify({sessionId:activeSession.id,token}),width:260,height:260,correctLevel:QRCode.CorrectLevel.M});
  else box.innerHTML='<p class="hint">⚠️ QR library load হয়নি — student-দের PIN ব্যবহার করতে বলুন, অথবা page refresh করুন।</p>';
  let left=45; $("#sessionCountdown").textContent=`${left}s পর বদলাবে`;
  clearInterval(sessionTimer);
  sessionTimer=setInterval(async()=>{
    left--; $("#sessionCountdown").textContent=`${left}s পর বদলাবে`;
    let att=[]; try{ att=(await dbAll("attendance")).filter(a=>a.classKey===activeSession.classKey); }catch{}
    $("#sessionCount").textContent=att.length;
    $("#sessionPresent").innerHTML=att.map(a=>`<div class="class-item"><span>${esc(a.studentName)} (Roll ${esc(a.roll)})</span><span class="pill present">✓</span></div>`).join("");
    if(left<=0){ clearInterval(sessionTimer); rotateSession().catch(e=>msg($("#sessionMsg"),"❌ QR/PIN update হয়নি: "+e.message)); }
  },1000);
}
async function openSession(){
  try{
    const date=$("#sessionDate").value||todayStr();
    const classes=await classesForDate(date);
    const c=classes.find(x=>x.id===$("#sessionClass").value);
    if(!c) return msg($("#sessionMsg"),"⚠️ আগে এই দিনের class যোগ করুন — উপরের ধাপ ১ অনুযায়ী Weekly Routine বা Daily Classes tab-এ যান।");
    const key=classKey(date,c);
    activeSession={id:"sess_"+key,classKey:key,date,subject:c.subject,teacher:c.teacher||"",open:true,createdBy:me.id,...newTokenPin(),expiresAt:Date.now()+50000};
    await dbSet("sessions",activeSession.id,activeSession);
    $("#sessionBox").classList.remove("hidden"); $("#closeSessionBtn").classList.remove("hidden");
    msg($("#sessionMsg"),`✅ Session চালু: ${c.subject}${c.teacher?` (${c.teacher})`:""} — এখন এই QR/PIN classroom screen-এ দেখান। Student-রা QR scan করে, অথবা screen-এর PIN নিজের app-এ লিখে attendance দেবে।`,true);
    await rotateSession();
  }catch(e){ msg($("#sessionMsg"),"❌ Session চালু হয়নি: "+e.message+" — internet/Firebase permission check করে আবার চেষ্টা করুন।"); }
}
async function closeSession(){
  if(!activeSession) return;
  clearInterval(sessionTimer);
  activeSession.open=false; activeSession.expiresAt=Date.now();
  try{ await dbSet("sessions",activeSession.id,activeSession); }catch(e){ msg($("#sessionMsg"),"❌ Session বন্ধ save হয়নি: "+e.message); }
  activeSession=null;
  $("#sessionBox").classList.add("hidden"); $("#closeSessionBtn").classList.add("hidden");
  msg($("#sessionMsg"),"Session বন্ধ করা হয়েছে।",true);
}

// ---------- Admin: routine & daily ----------
function classRow(c={subject:"",teacher:"",start:"10:00",end:"10:45"}){
  return `<div class="class-row" data-class-id="${esc(c.id||uid())}"><input class="cr-subject" placeholder="Subject" value="${esc(c.subject)}"><input class="cr-teacher" placeholder="Teacher-এর নাম (ঐচ্ছিক)" value="${esc(c.teacher||"")}"><input class="cr-start" type="time" value="${esc(c.start)}"><input class="cr-end" type="time" value="${esc(c.end)}"><button type="button" class="btn danger small cr-del">✕</button></div>`;
}
function readClassRows(container){
  return [...container.querySelectorAll(".class-row")].map(r=>({
    id:r.dataset.classId||uid(),subject:r.querySelector(".cr-subject").value.trim(),
    teacher:r.querySelector(".cr-teacher")?.value.trim()||"",
    start:r.querySelector(".cr-start").value,end:r.querySelector(".cr-end").value
  })).filter(c=>c.subject);
}
async function renderRoutine(){
  const routine=await dbGet("routine","weekly");
  $("#routineEditor").innerHTML=DAYS.map((name,day)=>`
    <div class="routine-day" data-day="${day}"><h3>${name}</h3>
      <div class="rows">${(routine?.days?.[day]||[]).map(classRow).join("")}</div>
      <button type="button" class="btn ghost small add-row">+ Class</button>
    </div>`).join("");
  bindClassRowButtons($("#routineEditor"));
}
function bindClassRowButtons(root){
  root.querySelectorAll(".add-row").forEach(b=>b.onclick=()=>{ b.previousElementSibling.insertAdjacentHTML("beforeend",classRow()); bindClassRowButtons(root); });
  root.querySelectorAll(".cr-del").forEach(b=>b.onclick=()=>b.closest(".class-row").remove());
}
async function saveRoutine(){
  try{
    const days={};
    $$("#routineEditor .routine-day").forEach(el=>{ days[el.dataset.day]=readClassRows(el); });
    const total=Object.values(days).flat().length;
    if(!total) return msg($("#routineMsg"),"⚠️ কোনো class লেখা হয়নি। দিনের নিচে “+ Class” চেপে subject ও সময় লিখে তারপর Save করুন।");
    await dbSet("routine","weekly",{days});
    await renderRoutine(); // reload rows so saved class ids stay stable
    msg($("#routineMsg"),`✅ Weekly routine save হয়েছে (${total}টি class)। পরের ধাপ: “▶ Session / QR” tab-এ গিয়ে আজকের class বেছে Session Open করুন।`,true);
    refreshSessionClasses();
  }catch(e){ msg($("#routineMsg"),"❌ Routine save হয়নি: "+e.message+" — internet check করে আবার Save করুন।"); }
}
async function loadDaily(){
 try{
  const date=$("#dailyDate").value||todayStr();
  const override=await dbGet("dailyClasses",date);
  const classes=override?(override.classes||[]):await classesForDate(date);
  $("#dailyHoliday").checked=!!override?.holiday;
  $("#dailyEditor").innerHTML=classes.map(classRow).join("")||classRow();
  bindClassRowButtons($("#dailyEditor"));
  msg($("#dailyMsg"),override?"এই দিনের override আছে।":"Routine থেকে load হয়েছে — বদলে Save করলেই এই দিনের জন্য override হবে।",true);
 }catch(e){ msg($("#dailyMsg"),"❌ Load হয়নি: "+e.message); }
}
async function saveDaily(){
  try{
    const date=$("#dailyDate").value||todayStr();
    const classes=readClassRows($("#dailyEditor"));
    if(!$("#dailyHoliday").checked && !classes.length)
      return msg($("#dailyMsg"),"⚠️ কোনো class লেখা হয়নি। “+ Class যোগ করুন” চেপে subject ও সময় লিখুন, অথবা ছুটি হলে উপরের checkbox দিন।");
    await dbSet("dailyClasses",date,{date,holiday:$("#dailyHoliday").checked,classes});
    await loadDaily(); // reload so saved ids stay stable
    msg($("#dailyMsg"),`✅ ${date} তারিখের class save হয়েছে (${classes.length}টি)। পরের ধাপ: “▶ Session / QR” tab-এ ঐ তারিখ বেছে Session Open করুন।`,true);
    refreshSessionClasses();
  }catch(e){ msg($("#dailyMsg"),"❌ Save হয়নি: "+e.message+" — internet check করে আবার চেষ্টা করুন।"); }
}
async function addTestClassToday(){
  try{
    const date=todayStr();
    const existing=await classesForDate(date);
    if(existing.some(c=>c.subject==="Test Class")){ gotoAdminTab("session"); $("#sessionDate").value=date; await refreshSessionClasses();
      return msg($("#sessionMsg"),"ℹ️ আজকের Test Class আগেই যোগ করা আছে — নিচে সেটি বেছে Session Open করুন।",true); }
    const now=new Date(), pad=n=>String(n).padStart(2,"0");
    const start=`${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const endD=new Date(now.getTime()+45*60000), end=`${pad(endD.getHours())}:${pad(endD.getMinutes())}`;
    const classes=[...existing,{id:uid(),subject:"Test Class",teacher:me.name,start,end}];
    await dbSet("dailyClasses",date,{date,holiday:false,classes});
    $("#dailyDate").value=date; await loadDaily();
    gotoAdminTab("session"); $("#sessionDate").value=date; await refreshSessionClasses();
    const sel=$("#sessionClass"); const opt=[...sel.options].find(o=>o.textContent.includes("Test Class")); if(opt) sel.value=opt.value;
    msg($("#sessionMsg"),"✅ আজকের জন্য Test Class যোগ হয়েছে। এখন “Session Open” চাপলেই QR ও PIN দেখাবে — student app থেকে scan/PIN দিয়ে test করুন। Test শেষে Daily Classes tab থেকে “Override মুছুন” চেপে মুছে ফেলুন।",true);
  }catch(e){ msg($("#sessionMsg"),"❌ Test class যোগ হয়নি: "+e.message); }
}

// ---------- Admin: students ----------
async function renderStudents(){
  const q=($("#studentSearch").value||"").toLowerCase();
  const users=(await dbAll("users")).filter(u=>!q||[u.name,u.roll,u.phone,u.email].join(" ").toLowerCase().includes(q));
  $("#studentList").innerHTML=users.map(u=>`
    <div class="student-item"><div><strong>${esc(u.name)}</strong> <span class="pill ${u.role==="admin"?"open":"present"}">${esc(u.role)}</span>
      <div class="muted">Roll ${esc(u.roll)} · ${esc(u.phone)} · ${esc(u.email)} · Device: ${u.deviceId?"bind করা":"bind নেই"}</div></div>
      <div class="row">
        ${u.role!=="admin"?`<button class="btn ghost small" data-act="promote" data-id="${u.id}">Admin করুন</button>`:""}
        <button class="btn ghost small" data-act="reset" data-id="${u.id}">Device Reset</button>
        ${u.id!==me.id?`<button class="btn danger small" data-act="delete" data-id="${u.id}">Delete</button>`:""}
      </div></div>`).join("")||'<p class="hint">কোনো student নেই।</p>';
  $$("#studentList [data-act]").forEach(b=>b.onclick=async()=>{
    const u=await dbGet("users",b.dataset.id); if(!u) return;
    if(b.dataset.act==="promote"&&confirm(`${u.name}-কে admin করবেন?`)) await dbSet("users",u.id,{role:"admin"});
    if(b.dataset.act==="reset"&&confirm(`${u.name}-এর device reset করবেন? পরের login-এর device bind হবে।`)) await dbSet("users",u.id,{deviceId:"",fingerprint:""});
    if(b.dataset.act==="delete"&&confirm(`${u.name}-কে delete করবেন?`)) await dbDelete("users",u.id);
    renderStudents();
  });
}

// ---------- Admin: reports ----------
let lastReport=[];
async function runReport(){
  const from=$("#reportFrom").value||todayStr(new Date(Date.now()-29*864e5));
  const to=$("#reportTo").value||todayStr();
  const total=await countClassesBetween(from,to);
  const students=(await dbAll("users")).filter(u=>u.role==="student");
  const att=(await dbAll("attendance")).filter(a=>a.date>=from&&a.date<=to);
  lastReport=students.map(s=>{
    const present=att.filter(a=>a.studentId===s.id).length;
    return {name:s.name,roll:s.roll,phone:s.phone,total,present,absent:Math.max(total-present,0),pct:total?Math.round(present/total*100):0};
  }).sort((a,b)=>String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true}));
  $("#reportTable").innerHTML=`<p class="hint">${from} → ${to} · মোট class: ${total}টি</p>
    <table><tr><th>Roll</th><th>নাম</th><th>মোট</th><th>উপস্থিত</th><th>অনুপস্থিত</th><th>%</th></tr>
    ${lastReport.map(r=>`<tr><td>${esc(r.roll)}</td><td>${esc(r.name)}</td><td>${r.total}</td><td>${r.present}</td><td>${r.absent}</td><td><strong>${r.pct}%</strong></td></tr>`).join("")}</table>`;
}
function exportCsv(){
  if(!lastReport.length) return alert("আগে report চালান।");
  const csv="\ufeffRoll,Name,Phone,Total Classes,Present,Absent,Percentage\n"+lastReport.map(r=>[r.roll,`"${r.name}"`,r.phone,r.total,r.present,r.absent,r.pct+"%"].join(",")).join("\n");
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  a.download="attendance-report.csv"; a.click();
}

// ---------- Wiring ----------
function showApp(){
  $("#authView").classList.add("hidden");
  $("#logoutBtn").classList.remove("hidden");
  const chip=$("#userChip"); chip.classList.remove("hidden");
  chip.textContent=`${me.name} · ${me.role==="admin"?"Admin":"Student"}`;
  if(me.role==="admin"){
    $("#adminView").classList.remove("hidden");
    $("#sessionDate").value=todayStr(); $("#dailyDate").value=todayStr();
    $("#reportTo").value=todayStr(); $("#reportFrom").value=todayStr(new Date(Date.now()-29*864e5));
    refreshSessionClasses(); renderRoutine(); loadDaily(); renderStudents();
    loadSettings().then(()=>{ $("#setLat").value=settings.lat||""; $("#setLng").value=settings.lng||""; $("#setRadius").value=settings.radius||300; $("#setDeptHead").value=settings.deptHead||"Tanjum Ara"; });
  } else {
    $("#studentView").classList.remove("hidden"); renderStudent();
  }
}
async function init(){
  const configured=await initFirebase().catch(()=>false);
  if(!configured){ $("#setupNotice").classList.remove("hidden"); $("#modeBadge").classList.remove("hidden"); await seedDemo().catch(()=>{}); }
  await loadSettings().catch(()=>{}); // settings unreadable while signed out — never block UI binding
  // restore demo session
  if(!fb){
    const saved=localStorage.getItem("att_session");
    if(saved){ const u=await dbGet("users",saved); if(u){ me=u; showApp(); } }
  } else {
    const {onAuthStateChanged}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
    onAuthStateChanged(fb.auth,async(user)=>{
      if(user && !me){ const u=await dbGet("users",user.uid); if(u){ me=u; showApp(); } }
    });
  }
  $$("[data-auth-tab]").forEach(t=>t.onclick=()=>{
    $$("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x===t));
    $("#loginForm").classList.toggle("hidden",t.dataset.authTab!=="login");
    $("#registerForm").classList.toggle("hidden",t.dataset.authTab!=="register");
  });
  $("#loginForm").onsubmit=async(e)=>{ e.preventDefault();
    try{ me=await login($("#loginEmail").value.trim(),$("#loginPassword").value);
      if(!fb) localStorage.setItem("att_session",me.id); showApp();
    }catch(err){ msg($("#authMsg"),"❌ "+err.message); } };
  $("#registerForm").onsubmit=async(e)=>{ e.preventDefault();
    try{ me=await register($("#regName").value.trim(),$("#regRoll").value.trim(),$("#regPhone").value.trim(),$("#regEmail").value.trim(),$("#regPassword").value);
      if(!fb) localStorage.setItem("att_session",me.id); showApp();
    }catch(err){ msg($("#authMsg"),"❌ "+err.message); } };
  $("#logoutBtn").onclick=logout;
  const installBtn=$("#installBtn");
  if(installBtn){
    installBtn.onclick=handleInstallClick;
    const isIos=/iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone;
    if(isIos && !standalone) installBtn.classList.remove("hidden"); // iOS: show Add-to-Home-Screen guidance
    if(standalone) installBtn.classList.add("hidden");
  }
  // student
  $("#scanBtn").onclick=()=>startScanner().catch(e=>msg($("#attendMsg"),"❌ Camera চালু হয়নি: "+e.message));
  $("#stopScanBtn").onclick=stopScanner;
  $("#pinBtn").onclick=async()=>{ const pin=$("#pinInput").value.trim();
    if(!/^\d{6}$/.test(pin)) return msg($("#attendMsg"),"⚠️ Classroom screen-এ QR-এর পাশে দেখানো ৬ সংখ্যার PIN-টি লিখুন। PIN প্রতি ৪৫ সেকেন্ডে বদলায় — পুরনো PIN চলবে না।");
    try{ const s=await giveAttendance({pin});
      msg($("#attendMsg"),`✅ Attendance সফল: ${s.subject}`,true); renderStudent();
    }catch(e){ msg($("#attendMsg"),"❌ "+e.message); } };
  // admin tabs
  $$("[data-admin-tab]").forEach(t=>t.onclick=()=>{
    $$("[data-admin-tab]").forEach(x=>x.classList.toggle("active",x===t));
    $$("[data-admin-panel]").forEach(p=>p.classList.toggle("hidden",p.dataset.adminPanel!==t.dataset.adminTab));
  });
  $("#sessionDate").onchange=refreshSessionClasses;
  $("#gotoRoutineBtn").onclick=()=>gotoAdminTab("routine");
  $("#gotoDailyBtn").onclick=()=>gotoAdminTab("daily");
  $("#testClassBtn").onclick=addTestClassToday;
  $("#openSessionBtn").onclick=openSession;
  $("#closeSessionBtn").onclick=closeSession;
  $("#saveRoutineBtn").onclick=saveRoutine;
  $("#loadDailyBtn").onclick=loadDaily;
  $("#addDailyClassBtn").onclick=()=>{ $("#dailyEditor").insertAdjacentHTML("beforeend",classRow()); bindClassRowButtons($("#dailyEditor")); };
  $("#saveDailyBtn").onclick=saveDaily;
  $("#clearDailyBtn").onclick=async()=>{ try{ await dbDelete("dailyClasses",$("#dailyDate").value||todayStr());
      msg($("#dailyMsg"),"✅ Override মুছে ফেলা হয়েছে — এখন weekly routine-এর class দেখাবে।",true);
      await loadDaily(); refreshSessionClasses();
    }catch(e){ msg($("#dailyMsg"),"❌ মুছতে পারেনি: "+e.message); } };
  $("#studentSearch").oninput=renderStudents;
  $("#runReportBtn").onclick=runReport;
  $("#exportCsvBtn").onclick=exportCsv;
  $("#useMyLocationBtn").onclick=async()=>{ try{ const l=await getLocation();
      $("#setLat").value=l.lat.toFixed(6); $("#setLng").value=l.lng.toFixed(6);
      msg($("#settingsMsg"),"📍 Location বসানো হয়েছে — Save করুন।",true);
    }catch(e){ msg($("#settingsMsg"),"❌ "+e.message); } };
  $("#saveSettingsBtn").onclick=async()=>{
    try{ settings={...settings,lat:+$("#setLat").value||0,lng:+$("#setLng").value||0,radius:+$("#setRadius").value||300,deptHead:$("#setDeptHead").value.trim()||"Tanjum Ara"};
      await dbSet("settings","main",settings); renderDeptHead();
      msg($("#settingsMsg"),"✅ Settings save হয়েছে।",true);
    }catch(e){ msg($("#settingsMsg"),"❌ Settings save হয়নি: "+e.message); }
  };
}
init();
