plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.devtools.ksp")
}

// هیچ کلید یا رمزی در مخزن نیست؛ همه از متغیر محیطی یا gradle property خوانده می‌شود.
fun prop(name: String): String =
    System.getenv(name) ?: (project.findProperty(name) as String?) ?: ""

fun q(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "ir.dastyar.vokala"
    compileSdk = 35

    defaultConfig {
        applicationId = "ir.dastyar.vokala"
        minSdk = 26
        targetSdk = 35
        versionCode = 9
        versionName = "0.9.0"

        // کلید «عمومی» RSA از پنل کافه‌بازار و شناسه محصول‌ها (از پنل بازار؛ حدسی نیست)
        buildConfigField("String", "BAZAAR_RSA_KEY", q(prop("BAZAAR_RSA_KEY")))
        buildConfigField("String", "SKU_MONTHLY", q(prop("SKU_MONTHLY")))
        buildConfigField("String", "SKU_QUARTERLY", q(prop("SKU_QUARTERLY")))
        buildConfigField("String", "SKU_LIFETIME", q(prop("SKU_LIFETIME")))
        buildConfigField("String", "BAZAAR_PAGE_URL", q("https://cafebazaar.ir/app/ir.dastyar.vokala"))
    }

    signingConfigs {
        create("release") {
            val ks = prop("KEYSTORE_PATH")
            if (ks.isNotEmpty()) {
                storeFile = file(ks)
                storePassword = prop("KEYSTORE_PASSWORD")
                keyAlias = prop("KEY_ALIAS")
                keyPassword = prop("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (prop("KEYSTORE_PATH").isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}

ksp { arg("room.schemaLocation", "$projectDir/schemas") }

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")

    val room = "2.6.1"
    implementation("androidx.room:room-runtime:$room")
    implementation("androidx.room:room-ktx:$room")
    ksp("androidx.room:room-compiler:$room")

    // پرداخت درون‌برنامه‌ای کافه‌بازار — نسخه/مختصات باید با مستندات رسمی Poolakey راستی‌آزمایی شود.
    implementation("ir.cafebazaar.poolakey:poolakey:2.2.0")

    testImplementation("junit:junit:4.13.2")
}
