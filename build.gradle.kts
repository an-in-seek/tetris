plugins {
	kotlin("jvm") version "2.4.21"
	kotlin("plugin.spring") version "2.4.21"
	kotlin("plugin.jpa") version "2.4.21"
	id("org.springframework.boot") version "4.2.0"
	id("io.spring.dependency-management") version "1.1.7"
}

group = "com.elseeker.game"
version = "0.0.1-SNAPSHOT"

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(25)
	}
}

repositories {
	mavenCentral()
}

// Mockito(spring-boot-starter-test)를 동적 에이전트 대신 -javaagent로 붙여 JDK 21+의 동적 에이전트 경고를 없앤다.
// 에이전트가 부트스트랩 클래스패스를 늘리면 나오는 CDS 경고는 테스트 JVM에서 CDS를 꺼서(-Xshare:off) 없앤다.
val mockitoAgent = configurations.create("mockitoAgent")

dependencies {
	implementation("org.springframework.boot:spring-boot-starter-thymeleaf")
	implementation("org.springframework.boot:spring-boot-starter-webmvc")
	implementation("org.springframework.boot:spring-boot-starter-data-jpa")
	implementation("org.springframework.boot:spring-boot-starter-flyway")
	implementation("org.flywaydb:flyway-database-postgresql")
	implementation("org.jetbrains.kotlin:kotlin-reflect")
	implementation("tools.jackson.module:jackson-module-kotlin")
	runtimeOnly("org.postgresql:postgresql")
	developmentOnly("org.springframework.boot:spring-boot-docker-compose")
	testImplementation("org.springframework.boot:spring-boot-starter-thymeleaf-test")
	testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
	testImplementation("org.springframework.boot:spring-boot-testcontainers")
	testImplementation("org.testcontainers:testcontainers-postgresql")
	testImplementation("org.jetbrains.kotlin:kotlin-test-junit5")
	testRuntimeOnly("org.junit.platform:junit-platform-launcher")
	mockitoAgent("org.mockito:mockito-core") { isTransitive = false }
}

kotlin {
	compilerOptions {
		freeCompilerArgs.addAll("-Xjsr305=strict")
	}
}

allOpen {
	annotation("jakarta.persistence.Entity")
	annotation("jakarta.persistence.MappedSuperclass")
	annotation("jakarta.persistence.Embeddable")
}

tasks.withType<Test> {
	useJUnitPlatform()
	val agentJar: FileCollection = mockitoAgent
	jvmArgumentProviders.add(CommandLineArgumentProvider { listOf("-javaagent:${agentJar.singleFile}", "-Xshare:off") })
}

// PRD §11.2: `./gradlew check`는 Kotlin 테스트와 `node --test`를 함께 실행한다.
val jsTest = tasks.register<Exec>("jsTest") {
	group = LifecycleBasePlugin.VERIFICATION_GROUP
	description = "Runs the JavaScript unit tests with node:test."
	val testFiles = fileTree("src/test/javascript") { include("**/*.test.js") }
	val passedMarker = layout.buildDirectory.file("test-results/jsTest/passed.txt")
	inputs.files(fileTree("src/main/resources/static/js")).withPropertyName("sources")
		.withPathSensitivity(PathSensitivity.RELATIVE)
	inputs.files(fileTree("src/test/javascript")).withPropertyName("tests")
		.withPathSensitivity(PathSensitivity.RELATIVE)
	inputs.files(fileTree("src/test/fixtures")).withPropertyName("fixtures")
		.withPathSensitivity(PathSensitivity.RELATIVE)
	inputs.files("package.json").withPropertyName("packageJson")
		.withPathSensitivity(PathSensitivity.RELATIVE)
	outputs.file(passedMarker)
	onlyIf("src/test/javascript has *.test.js files") { !testFiles.isEmpty }
	workingDir = layout.projectDirectory.asFile
	commandLine("node", "--test", "src/test/javascript/**/*.test.js")
	doLast { passedMarker.get().asFile.writeText("passed\n") }
}

tasks.check {
	dependsOn(jsTest)
}
