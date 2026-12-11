// Jalali/Gregorian conversion and calendar-domain helpers. Persist timestamps as ISO strings.
export function toEnglishDigits(value) {
  return String(value ?? "").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
}
export function jalaliToGregorian(jy,jm,jd) {
  jy += 1595;
  let days=-355668+365*jy+Math.floor(jy/33)*8+Math.floor(((jy%33)+3)/4)+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);
  let gy=400*Math.floor(days/146097); days%=146097;
  if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++;}
  gy+=4*Math.floor(days/1461);days%=1461;
  if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365;}
  let gd=days+1;const leap=(gy%4===0&&gy%100!==0)||gy%400===0;
  const months=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];let gm=0;
  while(gm<12&&gd>months[gm]){gd-=months[gm];gm++;}
  return [gy,gm+1,gd];
}
export function gregorianToJalali(gy,gm,gd){
  const gdm=[0,31,59,90,120,151,181,212,243,273,304,334];
  let jy=(gy<=1600)?0:979;gy-=(gy<=1600)?621:1600;
  const gy2=gm>2?gy+1:gy;
  let days=365*gy+Math.floor((gy2+3)/4)-Math.floor((gy2+99)/100)+Math.floor((gy2+399)/400)-80+gd+gdm[gm-1];
  jy+=33*Math.floor(days/12053);days%=12053;jy+=4*Math.floor(days/1461);days%=1461;
  if(days>365){jy+=Math.floor((days-1)/365);days=(days-1)%365;}
  const jm=days<186?1+Math.floor(days/31):7+Math.floor((days-186)/30);
  const jd=1+(days<186?days%31:(days-186)%30);
  return [jy,jm,jd];
}
export function jalaliMonthLength(jy,jm){
  if(jm<=6)return 31;if(jm<=11)return 30;
  const next=jalaliToGregorian(jy+1,1,1),last=new Date(Date.UTC(...[next[0],next[1]-1,next[2]]));
  last.setUTCDate(last.getUTCDate()-1);
  const [ly,lm,ld]=gregorianToJalali(last.getUTCFullYear(),last.getUTCMonth()+1,last.getUTCDate());
  return ld;
}
export function parseJalaliDate(value){
  const match=/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(toEnglishDigits(value).trim().replace(/-/g,"/"));
  if(!match)throw new Error("تاریخ را به صورت YYYY/MM/DD وارد کنید.");
  const jy=+match[1],jm=+match[2],jd=+match[3];
  if(jm<1||jm>12||jd<1||jd>jalaliMonthLength(jy,jm))throw new Error("تاریخ شمسی معتبر نیست.");
  const [gy,gm,gd]=jalaliToGregorian(jy,jm,jd);
  return {jy,jm,jd,isoDate:`${gy}-${String(gm).padStart(2,"0")}-${String(gd).padStart(2,"0")}`,date:new Date(Date.UTC(gy,gm-1,gd))};
}
export function formatJalaliDate(date){
  const [y,m,d]=gregorianToJalali(date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate());
  return `${y}/${String(m).padStart(2,"0")}/${String(d).padStart(2,"0")}`;
}
export function parseTime(value){
  const m=/^(\d{1,2}):(\d{2})$/.exec(toEnglishDigits(value).trim());
  if(!m)throw new Error("ساعت را به صورت HH:MM وارد کنید.");
  const h=+m[1],min=+m[2];if(h>23||min>59)throw new Error("ساعت معتبر نیست.");return h*60+min;
}
export function toLocalDateTime(jalaliDate,time){
  const p=parseJalaliDate(jalaliDate),minutes=parseTime(time),[y,m,d]=p.isoDate.split("-").map(Number);
  return new Date(Date.UTC(y,m-1,d,Math.floor(minutes/60)-3,minutes%60-30,0,0));
}
export function intervalsOverlap(a,b,c,d){return a<d&&c<b;}
export function eventIntervalsConflict(candidate,events,excludeId){
  const start=new Date(candidate.startAt).getTime(),end=new Date(candidate.endAt).getTime();
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return [];
  return events.filter(e=>{if(e.id===excludeId||e.status==="لغوشده")return false;const a=new Date(e.startAt).getTime(),b=new Date(e.endAt).getTime();return Number.isFinite(a)&&Number.isFinite(b)&&intervalsOverlap(start,end,a,b);});
}
export function isUpcomingEvent(event,now=new Date()){
  return !["لغوشده","برگزارشده"].includes(event.status)&&Number.isFinite(new Date(event.startAt).getTime())&&new Date(event.startAt).getTime()>=now.getTime();
}
