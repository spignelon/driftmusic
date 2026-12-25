import java.util.Properties

plugins { id("com.android.application") }

// Release signing: read from a properties file kept OUTSIDE the repository.
val signing = Properties().apply {
    val path = providers.gradleProperty("driftmusic.signing").orNull
        ?: "${System.getProperty("user.home")}/.config/driftmusic/keystore.properties"
    file(path).takeIf { it.exists() }?.inputStream()?.use { load(it) }
}

android {
    namespace = "com.ujjawalsaini.driftmusic"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.ujjawalsaini.driftmusic"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    if (signing.containsKey("storeFile")) signingConfigs.create("release") {
        storeFile = file(signing.getProperty("storeFile"))
        storePassword = signing.getProperty("storePassword")
        keyAlias = signing.getProperty("keyAlias")
        keyPassword = signing.getProperty("keyPassword")
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
}

// The app is the built site: run `npm run build` first, or use `npm run android`.
abstract class PackSite : DefaultTask() {
    @get:InputDirectory @get:PathSensitive(PathSensitivity.RELATIVE) abstract val site: DirectoryProperty
    @get:OutputDirectory abstract val assets: DirectoryProperty
    @get:javax.inject.Inject abstract val files: FileSystemOperations

    @TaskAction fun pack() {
        files.sync {
            from(site) { into("www") }
            into(assets)
            // Only of use in a browser.
            exclude("sw.js", "workbox-*.js", "_headers", "manifest.webmanifest", "icons/**")
        }
    }
}
val packSite = tasks.register<PackSite>("packSite") { site = rootProject.layout.projectDirectory.dir("../dist") }
androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(packSite, PackSite::assets) }
