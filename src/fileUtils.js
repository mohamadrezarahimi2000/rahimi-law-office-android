import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

const MIME_BY_EXTENSION = {
  pdf:"application/pdf", doc:"application/msword",
  docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls:"application/vnd.ms-excel",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt:"application/vnd.ms-powerpoint",
  pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt:"text/plain", md:"text/markdown", csv:"text/csv", json:"application/json",
  xml:"application/xml", rtf:"application/rtf", zip:"application/zip",
  jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp",
  gif:"image/gif", heic:"image/heic", mp4:"video/mp4", mov:"video/quicktime",
  m4v:"video/x-m4v", mp3:"audio/mpeg", wav:"audio/wav", m4a:"audio/mp4",
};
const TYPE_LABELS = {
  pdf:"سند PDF", word:"سند Word", excel:"فایل Excel", powerpoint:"فایل PowerPoint",
  image:"تصویر", video:"ویدئو", audio:"صوت", text:"متن", archive:"فایل فشرده",
  other:"فایل",
};
export function getFileExtension(file) {
  const name=String(file?.name||file?.fileName||"");
  const dot=name.lastIndexOf(".");
  return dot>0?name.slice(dot+1).toLowerCase():"";
}
export function getFileMetadata(file) {
  const extension=getFileExtension(file);
  const declaredMime=String(file?.mimeType||"").toLowerCase();
  const mimeType=(!declaredMime||declaredMime==="application/octet-stream")?(MIME_BY_EXTENSION[extension]||declaredMime||"application/octet-stream"):declaredMime;
  let type="other";
  if(mimeType==="application/pdf"||extension==="pdf")type="pdf";
  else if(mimeType.startsWith("image/"))type="image";
  else if(mimeType.startsWith("video/"))type="video";
  else if(mimeType.startsWith("audio/"))type="audio";
  else if(["doc","docx","odt"].includes(extension)||mimeType.includes("word"))type="word";
  else if(["xls","xlsx","ods"].includes(extension)||mimeType.includes("sheet")||mimeType.includes("excel"))type="excel";
  else if(["ppt","pptx","odp"].includes(extension)||mimeType.includes("presentation")||mimeType.includes("powerpoint"))type="powerpoint";
  else if(["txt","md","csv","json","xml","rtf","log"].includes(extension)||mimeType.startsWith("text/")||mimeType==="application/json")type="text";
  else if(["zip","rar","7z","gz","tar"].includes(extension))type="archive";
  return {
    name:String(file?.name||file?.fileName||"فایل بدون نام"),
    extension:extension?extension.toUpperCase():"بدون پسوند",
    type,
    typeLabel:TYPE_LABELS[type],
    mimeType,
    size:Number(file?.size||file?.fileSize||0),
  };
}
export function formatFileSize(bytes) {
  const n=Number(bytes);
  if(!Number.isFinite(n)||n<=0)return "حجم نامشخص";
  if(n<1024)return Math.round(n)+" بایت";
  if(n<1024*1024)return (n/1024).toFixed(1)+" کیلوبایت";
  if(n<1024*1024*1024)return (n/1024/1024).toFixed(1)+" مگابایت";
  return (n/1024/1024/1024).toFixed(2)+" گیگابایت";
}
export async function copyAssetsToAppStorage(assets) {
  if(!FileSystem.documentDirectory)throw new Error("فضای ذخیره‌سازی برنامه در دسترس نیست.");
  const picked=[];
  for(let i=0;i<assets.length;i++) {
    const asset=assets[i];
    if(!asset?.uri)throw new Error("نشانی یکی از فایل‌های انتخاب‌شده معتبر نیست.");
    const originalName=String(asset.name||asset.fileName||("document-"+(i+1)));
    const safeName=originalName.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-110)||("document-"+(i+1));
    const target=FileSystem.documentDirectory+Date.now().toString(36)+"-"+i+"-"+Math.floor(Math.random()*1e8)+"-"+safeName;
    await FileSystem.copyAsync({from:asset.uri,to:target});
    const copied=await FileSystem.getInfoAsync(target);
    if(!copied.exists)throw new Error("ذخیره فایل «"+originalName+"» تأیید نشد.");
    picked.push({
      id:Date.now().toString(36)+"-"+i+"-"+Math.floor(Math.random()*1e8),
      name:originalName,uri:target,
      size:Number(asset.size||asset.fileSize||copied.size||0),
      mimeType:asset.mimeType||MIME_BY_EXTENSION[getFileExtension({name:originalName})]||"application/octet-stream",
      savedAt:new Date().toISOString(),
    });
  }
  return picked;
}
export async function pickAndCopyFiles() {
  const result=await DocumentPicker.getDocumentAsync({multiple:true,copyToCacheDirectory:true,type:"*/*"});
  if(result.canceled)return null;
  const assets=Array.isArray(result.assets)?result.assets:[];
  if(!assets.length)throw new Error("فایل معتبری انتخاب نشد.");
  return copyAssetsToAppStorage(assets);
}

export async function embedAttachmentFile(file) {
  if(!file?.uri)throw new Error("نشانی یکی از فایل‌های پیوست ثبت نشده است.");
  const info=await FileSystem.getInfoAsync(file.uri);
  if(!info.exists)throw new Error("فایل «"+(file.name||"بدون نام")+"» در حافظه پیدا نشد.");
  return {...file,fileBase64:await FileSystem.readAsStringAsync(file.uri,{encoding:FileSystem.EncodingType.Base64})};
}
export async function restoreAttachmentFile(file) {
  if(!file?.fileBase64)return file;
  if(!FileSystem.documentDirectory)throw new Error("فضای ذخیره‌سازی برای بازیابی فایل در دسترس نیست.");
  const meta=getFileMetadata(file);
  const safeName=meta.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-110)||"restored-file";
  const uri=FileSystem.documentDirectory+"restore-"+Date.now().toString(36)+"-"+Math.floor(Math.random()*1e8)+"-"+safeName;
  await FileSystem.writeAsStringAsync(uri,file.fileBase64,{encoding:FileSystem.EncodingType.Base64});
  const info=await FileSystem.getInfoAsync(uri);
  if(!info.exists)throw new Error("بازیابی فایل «"+meta.name+"» تأیید نشد.");
  const clean={...file,uri,size:Number(info.size||file.size||0)};
  delete clean.fileBase64;
  return clean;
}
export async function embedCaseAttachments(cases=[]) {
  return Promise.all(cases.map(async record=>{
    const files={};
    for(const [group,list] of Object.entries(record.files||{}))files[group]=await Promise.all((list||[]).map(embedAttachmentFile));
    return {...record,files};
  }));
}
export async function restoreCaseAttachments(cases=[]) {
  return Promise.all(cases.map(async record=>{
    const files={};
    for(const [group,list] of Object.entries(record.files||{}))files[group]=await Promise.all((list||[]).map(restoreAttachmentFile));
    return {...record,files};
  }));
}
export async function embedRecordAttachments(records=[]) {
  return Promise.all(records.map(async record=>({...record,files:await Promise.all((record.files||[]).map(embedAttachmentFile))})));
}
export async function restoreRecordAttachments(records=[]) {
  return Promise.all(records.map(async record=>({...record,files:await Promise.all((record.files||[]).map(restoreAttachmentFile))})));
}
export async function embedFinanceAttachments(finance={}) {
  const result={...finance};
  for(const key of ["contracts","payments","expenses","checks"])result[key]=await embedRecordAttachments(finance[key]||[]);
  return result;
}
export async function restoreFinanceAttachments(finance={}) {
  const result={...finance};
  for(const key of ["contracts","payments","expenses","checks"])result[key]=await restoreRecordAttachments(finance[key]||[]);
  return result;
}

export async function downloadAndCopyFile(rawUrl) {
  let parsed;
  try { parsed=new URL(String(rawUrl||"").trim()); }
  catch (_) { throw new Error("نشانی اینترنتی معتبر نیست."); }
  if(!["http:","https:"].includes(parsed.protocol)||parsed.username||parsed.password)throw new Error("فقط نشانی مستقیم HTTP یا HTTPS قابل استفاده است.");
  if(!FileSystem.cacheDirectory)throw new Error("فضای موقت دریافت فایل در دسترس نیست.");
  const pathName=parsed.pathname.split("/").filter(Boolean).pop()||"downloaded-file";
  let name;
  try{name=decodeURIComponent(pathName);}catch(_){name=pathName;}
  const temp=FileSystem.cacheDirectory+"vakiltime-download-"+Date.now().toString(36)+"-"+Math.floor(Math.random()*1e8);
  try {
    const response=await FileSystem.downloadAsync(parsed.toString(),temp);
    const status=Number(response?.status||0);
    if(status<200||status>=300)throw new Error("سرور فایل را ارسال نکرد. کد پاسخ: "+status);
    const info=await FileSystem.getInfoAsync(response.uri);
    if(!info.exists||!Number(info.size))throw new Error("فایل دریافتی خالی یا نامعتبر است.");
    if(Number(info.size)>50*1024*1024)throw new Error("حجم فایل از سقف ۵۰ مگابایت بیشتر است.");
    const headers=response.headers||{};
    const contentType=String(headers["content-type"]||headers["Content-Type"]||"").split(";")[0].trim().toLowerCase();
    if(!/\.[a-z0-9]{1,10}$/i.test(name)) {
      const ext=Object.entries(MIME_BY_EXTENSION).find(([,mime])=>mime===contentType)?.[0];
      if(ext)name+="."+ext;
    }
    const files=await copyAssetsToAppStorage([{uri:response.uri,name,size:info.size,mimeType:contentType||MIME_BY_EXTENSION[getFileExtension({name})]||"application/octet-stream"}]);
    return files[0];
  } finally {
    try{await FileSystem.deleteAsync(temp,{idempotent:true});}catch(_){}
  }
}
