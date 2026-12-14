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
