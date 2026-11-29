# MSV FRRO Tracker

MSV 고객이 회사 공용 비밀번호로 FRRO 업무 진행 상황과 공개 서류를 확인하고, MSV 관리자가 신청 건과 비자 만료 알림을 관리하는 서비스입니다. FRRO 정부 사이트와 자동으로 연동하지 않으며, 진행 상태는 관리자가 직접 갱신합니다.

사용 도메인: `https://frro.mvsystem.in`

## 구성

- Next.js App Router, TypeScript, Tailwind CSS
- PostgreSQL, Prisma ORM 7
- 서버 세션 쿠키. 브라우저 localStorage는 사용하지 않습니다.
- 비공개 S3 호환 저장소. 로컬 개발에서 저장소 변수가 없으면 `.data/uploads`를 사용합니다.
- 이메일 제공자 API. 키가 없으면 미리보기만 저장하고 발송 성공으로 기록하지 않습니다.
- 비자 만료 45일 전 알림은 데이터베이스에 저장되고, 인증된 Cron 엔드포인트가 처리합니다.

고객 화면은 회사의 공개 신청 건만 보여 줍니다. 관리자 화면은 `/admin`이며 회사 비밀번호로 들어갈 수 없습니다.

## 데이터 모델

회사 접속(`Company`, `CompanyContact`)과 관리자(`AdminUser`)를 분리합니다. 신청자(`Applicant`)는 여러 비자(`VisaRecord`)와 여러 신청 건(`Application`)을 가질 수 있습니다. 관리자 목록용으로 신청자에 No., 한글/영문 이름, 비고를 두고, 비자에는 만료일과 FRRO(RP) 시작·종료일을 둡니다. 비자 만료일의 기준은 `VisaRecord`이며 신청 건에 만료일을 중복 저장하지 않습니다.

진행 이력(`ProgressEvent`)과 내부 메모(`InternalNote`)는 별도입니다. 서류(`Document`)와 파일 버전(`DocumentVersion`)도 분리하며, 버전마다 공개 여부를 가집니다. 알림 예약은 `NotificationJob`, 수신자별 결과는 `EmailDelivery`입니다. 세션, 로그인 시도, 작업 잠금, 관리자 감사 로그를 각각 저장합니다.

## 로컬 실행

Node.js 22 이상이 필요합니다.

```powershell
cd msv-frro-tracker
Copy-Item .env.example .env
docker compose up -d
npm install
npx prisma migrate deploy
```

`.env`에서 `SESSION_SECRET`, `CRON_SECRET`, `SEED_COMPANY_PASSWORD`를 직접 정한 뒤 관리자와 데모 데이터를 만듭니다.

```powershell
npm run admin:ensure-root
$env:ADMIN_LOGIN_ID="msv.admin"
$env:ADMIN_EMAIL="admin@msv.example"
$env:ADMIN_NAME="MSV Admin"
$env:ADMIN_PASSWORD="로컬에서-직접-정한-8자-이상"
npm run admin:create
npm run db:seed
npm run dev
```

로컬 개발용 초기 ROOT 계정은 아이디 `root`, 비밀번호 `admin123`입니다. ROOT만 `/admin/admins`에서 관리자 아이디를 발급할 수 있습니다. Railway에서는 12자 이상의 별도 `ROOT_INITIAL_PASSWORD`를 설정한 상태로 `npm run admin:ensure-root`를 한 번 실행합니다. 이 명령은 기존 ROOT 비밀번호를 변경하지 않습니다.

데모 시드는 `SEED_CONFIRM=local`일 때만 동작하며 운영 환경에서 실행하면 중단됩니다. 관리자를 먼저 만들면 샘플 서류와 내부 메모도 함께 만들어집니다. 비활성 회사는 고객 로그인 목록에 나오지 않습니다.

고객 로그인에는 시드의 공개 회사명과 `SEED_COMPANY_PASSWORD`를 사용합니다. 관리자는 `/admin/login`으로 접속합니다.

```powershell
npm test
```

최근 확인 내용은 [테스트 결과](docs/test-results.md)에 있습니다.

## 운영에 넣기 전에 필요한 설정

데이터베이스, `APP_URL`, `SESSION_SECRET`, `CRON_SECRET`이 있어야 로그인과 예약 작업이 동작합니다. 파일 업로드의 운영 저장은 S3 변수 다섯 개가 모두 있어야 합니다. 실제 메일은 `EMAIL_API_KEY`와 인증된 발신 도메인이 있어야 하며, 없으면 `.dev-emails` 미리보기만 남습니다.

자세한 절차는 다음 문서에 있습니다.

- [이메일 도메인 인증](docs/email-authentication.md)
- [스케줄러](docs/scheduler.md)
- [백업과 복구](docs/backup-and-recovery.md)

## 보안 메모

비밀번호는 scrypt로 해시합니다. 세션 토큰은 원문이 아니라 `SESSION_SECRET`을 포함한 해시만 저장합니다. 쿠키는 HttpOnly, SameSite=Lax이며 운영 환경에서는 Secure입니다. 변경 요청은 CSRF 토큰과 Next.js의 Origin 검사를 함께 사용합니다. 고객 조회는 세션의 회사 ID로 다시 제한하며, 내부 메모와 비공개 서류 메타데이터는 고객 쿼리에서 제외합니다.

Railway 운영에서 ROOT와 회사 한 곳을 초기화하려면 운영 앱 서비스에 `INITIAL_COMPANY_NAME`과 서로 다른 `ROOT_INITIAL_PASSWORD`, `INITIAL_COMPANY_PASSWORD`를 설정하고, DB 마이그레이션 이후 `npm run admin:bootstrap-production`을 실행합니다. 이 명령은 신청자나 데모 데이터를 생성하지 않습니다. 기존 계정의 비밀번호 및 기존 회사 설정을 보존합니다. 성공 후 초기화용 비밀번호 변수는 제거합니다.

### Railway DB 준비 상태

앱 서비스의 배포 전 명령에 `npm run db:migrate`를 지정하고, 상태 확인 경로를 `/api/health`로 지정합니다. DB 연결이 끊기거나 필요한 테이블 또는 컬럼이 없으면 상태 확인에서 HTTP 503을 반환합니다.

현재 비자를 신청자별 한 건으로 제한하는 마이그레이션이 포함되어 있습니다. 기존 DB에 한 신청자의 현재 비자가 여러 건이면 적용이 중단됩니다. 해당 신청자의 현재 비자를 확인한 다음 마이그레이션을 적용합니다.

### Gmail 발송 설정

Gmail을 사용하려면 앱 환경에 `EMAIL_PROVIDER=gmail`, `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`, `EMAIL_MODE=live`를 설정합니다. 개발 환경의 일반 발송은 `EMAIL_TEST_ALLOWLIST`에 지정한 수신 주소로 제한됩니다. 메일 연결 테스트에만 허용할 주소는 `EMAIL_CONNECTION_TEST_ALLOWLIST`에 추가합니다. Railway의 SMTP 연결은 Pro 이상에서 사용할 수 있습니다.

ROOT는 시스템 설정에서 회신 주소를 쉼표로 구분해 저장할 수 있습니다. 관리자도 연결 테스트를 실행할 수 있습니다. HTTPS 메일 공급자의 API 키를 화면에서 저장하려면 세션 비밀값과 별개인 32자 이상의 `MAIL_SETTINGS_ENCRYPTION_KEY`를 설정합니다. 이전에 세션 비밀값으로 저장한 API 키는 해당 비밀값을 바꾸기 전에 같은 API 키를 다시 저장하면 새 키로 암호화됩니다.
