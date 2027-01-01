# 오늘의 사주 로또

사주 데이터 기반 로또 행운번호분석 앱

- 생년월일시로 사주팔자를 계산하고, 월~금 요일마다 그날의 운에 맞춘 로또 6/45 번호를 1줄씩 뽑습니다.
- 구입한 로또를 QR(카메라 스캔·사진·주소) 또는 직접 입력으로 저장하고, 행운번호와 함께 당첨 여부를 비교합니다.
- 재미로 보는 번호입니다. 어떤 번호 조합이든 당첨 확률은 같습니다.

## 구성

| 경로 | 내용 |
|---|---|
| `src/core.js` | 사주·절기·음력 계산, 합·충, 운세 점수, 번호 추출, QR 주소 해석 |
| `src/fortune_text.js` | 더보기 운세(총운·재물운·애정운·소망운) 문구 |
| `src/app.js`, `src/template.html` | 화면 |
| `src/terms.json` | 1899~2101년 절기 시각표 (`npm run terms`로 다시 생성) |
| `android/` | Capacitor 안드로이드 프로젝트 |
| `tests/` | 계산 검증(`npm test`), 화면 검증(`python3 tests/ui_test.py`, `hot_test.py`, `alarm_test.py`, Playwright 필요) |

## 테스트용 APK

`main` 브랜치에 올리면 GitHub Actions가 APK를 만들어 Releases의 `saju-lotto-test`에 `lotto-myeongri-test.apk`로 올립니다.

## PC에서 직접 빌드

Node 24 이상, JDK 21, Android SDK가 필요합니다.

```
npm ci
npm test
npm run sync
cd android && ./gradlew assembleDebug
```

## 참고

- 화면에 보이는 버전은 `package.json`의 `version`입니다(0.4.0 → v0.4). 버전업 때마다 0.1씩 올리고, 정식 출시 때 1.0.0(v1.0)으로 바꿉니다.

- `android/app/test.keystore`는 테스트 설치용 서명 키입니다(비밀번호 `android`). 플레이스토어 배포에는 별도의 키를 사용합니다.
- 당첨번호 자동 조회는 동행복권 사이트의 내부 조회 주소를 사용합니다. 공식 공개 API가 아니어서 바뀌거나 막힐 수 있고, 그때는 직접 입력으로 넘어갑니다.
