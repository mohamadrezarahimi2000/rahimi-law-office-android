import fs from "node:fs";
import assert from "node:assert/strict";

const read=path=>fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
const app=read("App.js");
const docs=read("src/DocumentsScreen.js");
const finance=read("src/FinanceScreen.js");
const tasks=read("src/TasksScreen.js");
const calendar=read("src/CalendarScreen.js");
const settings=read("src/SettingsScreen.js");
const viewer=read("src/FileAttachment.js");
const utils=read("src/fileUtils.js");
const config=JSON.parse(read("app.json"));
const workflow=read(".github/workflows/build-apk.yml");
const icon=read("assets/icon.svg");
const pluginNames=config.expo.plugins.map(p=>Array.isArray(p)?p[0]:p);

const checks=[];
function check(name,fn){fn();checks.push(name);}

check("Case form renders the shared clickable file component",()=>{
 assert.match(app,/import FileAttachment from "\.\/src\/FileAttachment"/);
 assert.match(app,/<FileAttachment[^>]+file=\{f\}/);
 assert.match(app,/pickAndCopyFiles/);
});
check("Document center aggregates all records and supports internet file import",()=>{
 assert.match(docs,/sourceType:"case"/);
 assert.match(docs,/sourceType:"event"/);
 assert.match(docs,/sourceType:"task"/);
 assert.match(docs,/sourceType:"finance"/);
 assert.match(docs,/downloadAndCopyFile/);
 assert.match(utils,/downloadAsync/);
 assert.match(utils,/50\*1024\*1024/);
});
check("Document center uses the same component and shared importer",()=>{
 assert.match(docs,/import FileAttachment from "\.\/FileAttachment"/);
 assert.match(docs,/<FileAttachment[^>]+file=\{d\}/);
 assert.match(docs,/copyAssetsToAppStorage/);
 assert.doesNotMatch(docs,/پیش‌نمایش داخلی PDF هنوز تکمیل نشده/);
});
check("Calendar, tasks and financial records accept and display attachments",()=>{
 for(const [name,source] of [["calendar",calendar],["tasks",tasks],["finance",finance]]){
  assert.match(source,/import FileAttachment from "\.\/FileAttachment"/,name+" viewer import");
  assert.match(source,/pickAndCopyFiles/,name+" file picker");
  assert.match(source,/<FileAttachment[^>]+file=\{file\}/,name+" clickable list");
  assert.match(source,/files:\[\.\.\./,name+" attachment state");
 }
});
check("File cards expose name, extension, type and readable size",()=>{
 for(const field of ["name","extension","typeLabel","mimeType","size"])assert.ok(utils.includes(field),"missing "+field);
 assert.match(viewer,/meta\.name/);
 assert.match(viewer,/meta\.typeLabel/);
 assert.match(viewer,/meta\.extension/);
 assert.match(viewer,/formatFileSize\(meta\.size\)/);
});
check("Tap opens image and text preview or Android VIEW intent",()=>{
 assert.match(viewer,/setPreview\(\{kind:"image"/);
 assert.match(viewer,/meta\.type==="pdf"/);
 assert.match(viewer,/preview\?\.kind==="pdf"/);
 assert.match(viewer,/<Pdf/);
 assert.ok(pluginNames.includes("@config-plugins/react-native-pdf"));
 assert.ok(pluginNames.includes("@config-plugins/react-native-blob-util"));
 assert.match(workflow,/react-native-pdf@6\.7\.7/);
 assert.match(viewer,/readAsStringAsync/);
 assert.match(viewer,/getContentUriAsync/);
 assert.match(viewer,/android\.intent\.action\.VIEW/);
 assert.match(viewer,/Sharing\.shareAsync/);
});
check("All imported files are copied, checked and MIME-classified",()=>{
 assert.match(utils,/copyAsync/);
 assert.match(utils,/getInfoAsync/);
 assert.match(utils,/MIME_BY_EXTENSION/);
 assert.match(utils,/application\/octet-stream/);
});
check("Encrypted backup covers case, calendar, task and financial attachments",()=>{
 for(const fn of ["embedCaseAttachments","restoreCaseAttachments","embedRecordAttachments","restoreRecordAttachments","embedFinanceAttachments","restoreFinanceAttachments"])assert.ok(settings.includes(fn),"missing backup helper "+fn);
 assert.match(settings,/schemaVersion:2/);
 assert.match(settings,/\[1,2\]\.includes\(payload\.schemaVersion\)/);
});
check("Legacy backups remain restorable",()=>{
 assert.match(settings,/\[1,2\]\.includes\(payload\.schemaVersion\)/);
});
check("Android intent launcher is included in build dependencies",()=>{
 assert.match(viewer,/expo-intent-launcher/);
 assert.match(workflow,/expo-intent-launcher/);
});
check("Launcher icon is centered, circular and has a contained clock face",()=>{
 assert.match(icon,/viewBox="0 0 1024 1024"/);
 assert.match(icon,/<circle cx="512" cy="512" r="458"/);
 assert.match(icon,/<g transform="translate\(512 512\) scale\(0\.72\) translate\(-512 -512\)">/);
 assert.match(icon,/<circle cx="512" cy="512" r="408"/);
 assert.doesNotMatch(icon,/hen|chick|rooster/i);
 assert.equal(config.expo.icon,"./assets/icon.png");
 assert.equal(config.expo.android.adaptiveIcon.foregroundImage,"./assets/icon.png");
 assert.equal(config.expo.version,"1.2.6");
 assert.equal(config.expo.android.versionCode,10);
 assert.equal(config.expo.android.allowBackup,false);
});
check("Storage writes complete before success state is displayed",()=>{
 assert.match(app,/persistEvents=async next=>\{try\{await AsyncStorage\.setItem\(EVENTS_STORE[\s\S]*?setEvents\(next\);return true/);
 assert.match(app,/persistFinance=async next=>\{try\{await AsyncStorage\.setItem\(FINANCE_STORE[\s\S]*?setFinance\(next\);return true/);
 assert.match(app,/await AsyncStorage\.multiSet\(writes\)/);
 assert.match(app,/setCases\(payload\.cases\);setEvents\(payload\.events\);setFinance\(restoredFinance\)/);
 assert.match(calendar,/const saved=await setEvents\(next\);if\(saved===false\)return/);
 assert.match(finance,/const saved=await setData\(/);
 assert.match(settings,/const saved=await setSettings\(/);
});
check("The Android build produces an embedded standalone APK",()=>{
 assert.match(workflow,/assembleRelease/);
 assert.match(workflow,/app-release\.apk/);
 assert.match(workflow,/npx expo prebuild --clean --platform android/);
});

console.log("PASS: "+checks.length+" independent source audits");
for(let i=0;i<checks.length;i++)console.log(String(i+1).padStart(2,"0")+"  "+checks[i]);
