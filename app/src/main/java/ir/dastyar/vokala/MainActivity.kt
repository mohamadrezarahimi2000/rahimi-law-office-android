package ir.dastyar.vokala

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import ir.dastyar.vokala.core.AppLock
import ir.dastyar.vokala.core.Billing
import ir.dastyar.vokala.core.Reminders
import ir.dastyar.vokala.ui.*
import kotlinx.coroutines.launch
import kotlin.system.exitProcess

class MainActivity : ComponentActivity() {
    private val vm: AppViewModel by viewModels()
    private lateinit var billing: Billing
    private lateinit var lock: AppLock
    private var locked by mutableStateOf(false)
    private var stoppedAt = 0L

    private val unlock = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == RESULT_OK) locked = false
    }
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    private fun askUnlock() { lock.challenge()?.let { unlock.launch(it) } ?: run { locked = false } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // اطلاعات محرمانه‌اند: عکس‌برداری از صفحه و پیش‌نمایش در برنامه‌های اخیر مسدود می‌شود
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        lock = AppLock(this)
        billing = Billing(this)
        Reminders.ensureChannel(this)
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
        lifecycleScope.launch { Reminders.rescheduleAll(this@MainActivity) }
        billing.refresh()
        if (lock.enabled) { locked = true; askUnlock() }

        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme { Surface(Modifier.fillMaxSize()) { if (locked) LockedScreen() else AppRoot() } }
            }
        }
    }

    override fun onStop() { super.onStop(); stoppedAt = System.currentTimeMillis() }
    override fun onStart() {
        super.onStart()
        if (lock.enabled && stoppedAt > 0 && System.currentTimeMillis() - stoppedAt > 30_000 && !locked) { locked = true; askUnlock() }
    }
    override fun onDestroy() { billing.close(); super.onDestroy() }

    @Composable
    private fun LockedScreen() {
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("برنامه قفل است", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(12.dp))
            Button(onClick = { askUnlock() }) { Text("باز کردن قفل") }
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun AppRoot() {
        var tab by rememberSaveable { mutableIntStateOf(0) }
        var caseId by rememberSaveable { mutableStateOf<String?>(null) }
        var extra by rememberSaveable { mutableStateOf<String?>(null) }   // subscription | settings
        var menu by remember { mutableStateOf(false) }
        val msg by vm.message.collectAsState()
        val snack = remember { SnackbarHostState() }
        LaunchedEffect(msg) { msg?.let { snack.showSnackbar(it); vm.message.value = null } }
        BackHandler(enabled = caseId != null || extra != null) { if (extra != null) extra = null else caseId = null }

        val tabs = listOf("پرونده‌ها" to Icons.Default.Folder, "تقویم" to Icons.Default.DateRange, "مالی" to Icons.Default.AccountBalanceWallet,
            "کارها" to Icons.Default.CheckCircle, "معرفی" to Icons.Default.Info)
        val openCase = caseId
        Scaffold(
            snackbarHost = { SnackbarHost(snack) },
            topBar = {
                TopAppBar(title = { Text("دستیار هوشمند وکلا") }, actions = {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, "منو") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(text = { Text("اشتراک") }, onClick = { menu = false; extra = "subscription" })
                        DropdownMenuItem(text = { Text("تنظیمات و امنیت") }, onClick = { menu = false; extra = "settings" })
                    }
                })
            },
            bottomBar = {
                NavigationBar {
                    tabs.forEachIndexed { i, (label, icon) ->
                        NavigationBarItem(selected = tab == i && extra == null && caseId == null, onClick = { tab = i; extra = null; caseId = null },
                            icon = { Icon(icon, label) }, label = { Text(label) })
                    }
                }
            },
        ) { pad ->
            Box(Modifier.padding(pad).fillMaxSize()) {
                when {
                    extra == "subscription" -> SubscriptionScreen(billing)
                    extra == "settings" -> SettingsScreen(lock) { restartAfterRestore() }
                    openCase != null -> CaseWorkspace(vm, openCase) { caseId = null }
                    else -> when (tab) {
                        0 -> CasesScreen(vm) { caseId = it }
                        1 -> CalendarScreen(vm)
                        2 -> FinanceScreen(vm)
                        3 -> TasksScreen(vm)
                        else -> IntroScreen()
                    }
                }
            }
        }
    }

    /** پس از بازیابی پشتیبان، فرایند برنامه باید از نو ساخته شود تا دیتابیس تازه خوانده شود. */
    private fun restartAfterRestore() {
        runOnUiThread {
            startActivity(Intent.makeRestartActivityTask(packageManager.getLaunchIntentForPackage(packageName)!!.component))
            exitProcess(0)
        }
    }
}
