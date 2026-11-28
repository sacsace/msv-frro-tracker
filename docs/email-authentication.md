# 이메일 발신 도메인 인증

발신 주소는 `EMAIL_FROM`입니다. 운영에서는 `notices@frro.mvsystem.in`처럼 `frro.mvsystem.in` 또는 조직이 소유한 도메인을 사용합니다. 제공자 예시는 Resend이며, `EMAIL_API_URL`을 바꾸면 같은 JSON 형식의 API를 사용할 수 있습니다.

## SPF

도메인 DNS에 제공자가 안내하는 SPF TXT 레코드를 추가합니다. 이미 SPF가 있으면 레코드를 새로 만들지 말고 기존 값에 제공자 메커니즘을 합칩니다. SPF TXT 레코드는 하나만 유효합니다.

예시 형태:

```text
v=spf1 include:amazonses.com ~all
```

실제 include 값은 선택한 제공자의 현재 문서를 따릅니다.

## DKIM

제공자 콘솔에서 도메인을 추가하면 DKIM용 CNAME 또는 TXT 레코드가 발급됩니다. 세 개의 선택자 레코드를 모두 등록하고, 제공자 화면에서 verified가 된 뒤에만 운영 발송을 켭니다. 애플리케이션 코드는 DKIM 서명을 직접 만들지 않습니다. 제공자가 서명합니다.

## DMARC

SPF와 DKIM이 통과한 뒤 DMARC를 추가합니다. 처음에는 모니터링 정책으로 시작합니다.

```text
v=DMARC1; p=none; rua=mailto:dmarc@mvsystem.in; adkim=s; aspf=s
```

보고서를 확인한 뒤 `p=quarantine`, 이후 `p=reject`로 올립니다. 발신 도메인과 헤더 From 도메인이 같아야 정렬에 통과합니다.

## 애플리케이션 설정

1. DNS 인증이 끝난 주소를 `EMAIL_FROM`과 `EMAIL_REPLY_TO`에 넣습니다.
2. `EMAIL_API_KEY`를 설정하고 `EMAIL_MODE=live`로 둡니다.
3. 관리자 화면에서 테스트 주소로만 먼저 보냅니다. 테스트 성공은 정기 알림 완료가 아닙니다.
4. 개발 환경에서는 `EMAIL_TEST_ALLOWLIST`에 있는 주소만 실제 API로 전달됩니다. 허용 목록에 없는 주소는 제공자를 호출하지 않습니다.
5. API 키가 없거나 `EMAIL_MODE=preview`이면 `.dev-emails`에만 저장하고 상태를 `PREVIEWED`로 남깁니다. 이 상태는 발송 성공이 아닙니다.

메일에는 회사명, 신청자 이름, 비자 종류, 만료일, 남은 일수, MSV 담당자, 로그인 주소만 넣습니다. 비밀번호, 여권번호, 서류 내용은 넣지 않으며 연장 가능 여부나 법정 기한을 단정하지 않습니다.
