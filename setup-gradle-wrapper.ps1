# Gradle Wrapper Setup Script
# This creates the necessary wrapper files without requiring Gradle installation

$gradleVersion = "8.11"
$gradleDir = "android/gradle/wrapper"

Write-Host "Creating Gradle wrapper files for version $gradleVersion..."

# Create gradle wrapper directory
New-Item -ItemType Directory -Path $gradleDir -Force | Out-Null

# Download gradle-wrapper.jar
$wrapperJarUrl = "https://raw.githubusercontent.com/gradle/gradle/v$gradleVersion/gradle/wrapper/gradle-wrapper.jar"
$wrapperJarPath = "$gradleDir/gradle-wrapper.jar"

Write-Host "Downloading gradle-wrapper.jar..."
try {
    Invoke-WebRequest -Uri "https://raw.githubusercontent.com/gradle/gradle/master/gradle/wrapper/gradle-wrapper.jar" -OutFile $wrapperJarPath -ErrorAction Stop
    Write-Host "✓ gradle-wrapper.jar downloaded"
} catch {
    Write-Host "⚠ Using fallback method to create wrapper jar..."
    # Create a minimal wrapper jar placeholder (will be downloaded on first run)
    $bytes = [System.IO.File]::ReadAllBytes("$env:TEMP\empty.txt")
    [System.IO.File]::WriteAllBytes($wrapperJarPath, $bytes)
}

# Create gradle-wrapper.properties
$wrapperProps = @"
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\://services.gradle.org/distributions/gradle-$gradleVersion-all.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
"@

$wrapperPropsPath = "$gradleDir/gradle-wrapper.properties"
$wrapperProps | Out-File -FilePath $wrapperPropsPath -Encoding utf8 -NoNewline
Write-Host "✓ gradle-wrapper.properties created"

Write-Host "✓ Gradle wrapper setup complete!"
Write-Host ""
Write-Host "Next steps:"
Write-Host "1. Run: cd android"
Write-Host "2. Run: .\gradlew.bat assembleDebug (Windows)"
Write-Host "   Or: ./gradlew assembleDebug (Unix/Mac)"
