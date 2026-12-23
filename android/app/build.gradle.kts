plugins {
    id("com.android.application")
}

android {
    namespace = "com.addabuzz.live"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.addabuzz.live"
        minSdk = 26
        targetSdk = 35
        versionCode = 32
        versionName = "1.2.11"
    }

    signingConfigs {
        create("release") {
            storeFile = file("../addabuzz-release.keystore")
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = "addabuzz"
            keyPassword = System.getenv("KEY_PASSWORD")
            enableV1Signing = true
            enableV2Signing = true
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

val syncWebAssets by tasks.registering(Sync::class) {
    from(rootProject.file("../dist")) {
        exclude("addabuzz-live.apk")
    }
    into(layout.projectDirectory.dir("src/main/assets"))
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
