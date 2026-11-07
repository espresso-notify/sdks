/** A Kotlin DSL project of the shape `npx @react-native-community/cli init` does not write but teams keep: both files as `.kts`. */
export const KTS_ROOT = `buildscript {
    val kotlinVersion = "2.1.20"
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle")
        classpath("com.facebook.react:react-native-gradle-plugin")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin")
    }
}

apply(plugin = "com.facebook.react.rootproject")
`;

export const KTS_APP = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.facebook.react")
}

android {
    namespace = "com.helloworld"
    compileSdk = 36
}

dependencies {
    implementation("com.facebook.react:react-android")
}
`;
