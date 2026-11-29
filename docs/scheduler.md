# 비자 만료 알림 스케줄

알림 시각과 재시도 상태는 PostgreSQL에 저장합니다. 웹 서버 메모리 타이머에 의존하지 않으므로 프로세스가 재시작되어도 예약이 사라지지 않습니다.

매일 인도 시간 오전 9시에 아래 주소를 한 번 호출합니다.

```text
POST https://frro.mvsystem.in/api/cron/visa-reminders
Authorization: Bearer <CRON_SECRET>
```

인도 표준시는 UTC+5:30이고 서머타임이 없습니다. 오전 9시는 UTC 03:30입니다. 만료 45일 전부터 만료일까지, 해당 비자와 관련된 체류허가·비자 연장·비자 전환 신청이 진행 중이지 않으면 하루 한 번 알립니다. 현재 비자에 연결된 신청과 비자 연결이 없는 동일 신청자의 진행 중인 신청을 확인합니다. 보관·완료·반려·취소된 신청은 진행 중에 포함하지 않습니다. 이전 날짜의 알림은 소급 발송하지 않습니다.

## cron

```cron
30 3 * * * curl --fail-with-body -X POST -H "Authorization: Bearer $CRON_SECRET" https://frro.mvsystem.in/api/cron/visa-reminders
```

## systemd

```ini
[Timer]
OnCalendar=*-*-* 09:00:00 Asia/Kolkata
Persistent=true
```

서비스는 위와 같은 curl 명령을 실행합니다. `Persistent=true`이면 서버가 꺼져 있던 동안 놓친 시각을 복귀한 뒤 한 번 실행합니다.

## Vercel Cron

`vercel.json` 일정은 UTC 기준입니다.

```json
{ "crons": [{ "path": "/api/cron/visa-reminders", "schedule": "30 3 * * *" }] }
```

Vercel Cron이 Authorization 헤더를 직접 넣지 못하면 배포 환경의 Cron 설정에서 `CRON_SECRET`을 `Authorization: Bearer`로 전달합니다. 비밀이 없는 호출은 401입니다.

## Windows 작업 스케줄러

서버 시간대가 인도 표준시라면 매일 09:00에 PowerShell을 실행합니다.

```powershell
Invoke-RestMethod -Method Post -Headers @{ Authorization = "Bearer $env:CRON_SECRET" } -Uri "https://frro.mvsystem.in/api/cron/visa-reminders"
```

시간대가 UTC라면 03:30으로 예약합니다.

## 잠금과 중복

동시에 두 번 호출되면 `SchedulerLock` 행이 10분 동안 두 번째 실행을 막습니다. 잠금을 가진 프로세스가 중단되면 만료 시각 이후의 다음 호출이 잠금을 가져갑니다. 비자·만료일·인도 기준 날짜·수신자별 운영 발송은 `EmailDelivery.dedupeKey` 고유 제약으로 하루에 한 번만 생성됩니다. 제공자에는 Idempotency-Key를 보냅니다.

같은 날 다시 호출하면 실패 건은 재시도 대기 시간과 최대 횟수를 적용합니다. 날짜가 바뀌면 전날 미발송 건을 취소하고 새 날짜의 알림 여부를 평가합니다. 응답이 없거나 성공 식별자가 없으면 `UNCERTAIN`으로 두고 자동 재발송하지 않습니다. 관리자 화면에서 확인한 뒤 수동 재발송할 수 있습니다.
