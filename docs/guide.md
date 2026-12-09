# 레이아웃 가이드

## 테마

새 덱은 `minimal-dark` 테마를 씁니다. 검은 바탕에 흰 글자입니다. 첫 섹션 파일(`sections/00.md`) front matter에 `theme: minimal-dark`를 적습니다. 흰 바탕이 필요하면 그 줄을 `theme: minimal`로 바꿉니다. 두 테마는 레이아웃이 같고 색만 다릅니다(아래 "minimal-dark" 절). `make`는 `THEME`를 따로 주지 않으면 이 front matter 값을 읽고, 값이 없으면 `minimal-dark`로 빌드합니다.

`bai-flat`은 기존 덱(p001부터 p017까지)이 쓰는 테마이고 그대로 둡니다. 기존 덱의 front matter가 `theme: bai-flat`이라 기본 빌드에서 자동으로 bai-flat이 잡힙니다.

| | minimal | bai-flat |
|---|---|---|
| 슬라이드 제목(h2) | 선택. 없으면 본문이 위 여백부터 시작 | 상단 주황 바 고정 |
| 장식 | 없음. 페이지 번호와 `header:` 문자열만 아래 여백에 작게 | 로고, 페이지 번호 박스, 진행 막대 |
| 색 | 의미가 있을 때만: `mark`, `bad`, `good` | 브랜드 주황과 여러 강조색 |
| 글꼴 | Pretendard Variable, 코드는 D2Coding | Inter Display, Pretendard, D2Coding |

글꼴 파일과 OFL 라이선스 전문은 저장소 `fonts/`에 있고 두 테마 모두 `themes/<테마>/fonts` 링크로 읽습니다. CDN을 쓰지 않으므로 PDF 빌드가 오프라인에서도 같은 글꼴로 나옵니다.

아래 레이아웃 설명은 minimal과 minimal-dark에 똑같이 적용됩니다. 색 이름은 밝은 테마 기준입니다. bai-flat에만 있는 클래스는 마지막 절에 모았습니다.

## minimal의 기본 규칙

- 본문 32px, 제목 52px입니다. 짧은 불릿 여섯 개 정도가 한 슬라이드의 한계이고 넘치면 자동 축소가 글자를 줄여 눈에 띄게 작아집니다. 이때는 슬라이드를 나눕니다.
- 제목은 청중이 먼저 읽어야 할 때만 둡니다. 제목이 없으면 아무 자리도 비워 두지 않습니다.
- 본문이 그림 문단 하나뿐인 슬라이드는 클래스 없이도 그림이 남은 캔버스를 다 채웁니다. 제목이 있으면 제목 아래 영역을, 없으면 슬라이드 전체를 씁니다. 목록, 표, 코드, 인용, h3, div가 하나라도 있으면 이 규칙은 적용되지 않습니다.
- `###### 라벨`(h6)은 제목 위에 다는 작은 회색 라벨입니다. 구간 이름 정도만 씁니다.
- 의미 색은 인라인 span으로 겁니다.
  - `<span class="mark">`: 봐야 할 단어, 파란색 굵은 글자
  - `<span class="bad">`, `<span class="good">`: 전과 후, 틀린 것과 맞는 것. 짙은 빨강과 짙은 초록
  - `class="bad-bg"`, `class="good-bg"`: 표 칸이나 div에 까는 옅은 배경
  - `<span class="muted">`: 보조 글자
- `header:` front matter 문자열은 왼쪽 아래, 페이지 번호는 오른쪽 아래에 작게 찍힙니다. 표지와 구분 슬라이드에서는 둘 다 숨깁니다.

## 레이아웃 클래스

### 1. 기본 슬라이드

`---` 구분자 다음에 일반 Markdown을 씁니다.

### 2. 표지 (title)

`<!-- _class: title -->`

h1 제목에 주제와 행사 이름을, h2에 부제를, 문단 하나에 발표자 이름을 씁니다. 날짜는 쓰지 않습니다. 영어 덱의 표지, 구분 슬라이드, 마지막 슬라이드 제목은 Title Case입니다(`docs/slide-style.md`).

### 3. 구분 슬라이드 (divider)

`<!-- _class: divider -->`

h1 하나만 씁니다. 부제는 제목에 없는 맥락이 있을 때만 h2로 답니다.

### 4. 한 문장 슬라이드 (statement)

`<!-- _class: statement -->`

한 줄에서 네 줄까지의 짧은 문장을 가운데에 크게 띄웁니다. 문단마다 한 줄입니다. 강조할 말은 `<span class="mark">`로 감쌉니다.

### 5. 2단 분할 (two-col)

`<!-- _class: two-col -->`

명시적 `<div>` 두 개가 좌우 열입니다. h2가 있으면 두 열 위에 걸칩니다. 두 열은 같은 종류여야 합니다. 텍스트와 텍스트, 또는 그림과 그림입니다. 그림 두 장이면 각 그림이 제목 아래 남은 높이와 열 너비를 채웁니다. 텍스트와 그림을 나란히 두는 레이아웃은 없습니다. 그림 비율에 따라 어색해지므로 그림 슬라이드에 짧은 캡션(figure-caption)이나 불릿(diagram-top)을 답니다. 비율: `<style scoped>section { --cols: 1fr 2fr; }</style>`
```
<div>

### 왼쪽 열 제목
- 내용

</div>

<div>

### 오른쪽 열 제목
- 내용

</div>
```

### 6. 그림 한 장과 캡션 (figure-caption)

`<!-- _class: figure-caption -->`

그림 다음 문단이 캡션이고 그림은 캡션 자리를 뺀 영역을 채웁니다.

### 7. 그림 위, 불릿 아래 (diagram-top)

`<!-- _class: diagram-top -->`

넓고 낮은 그림(흐름, 타임라인)을 위에 두고 불릿 두세 개를 아래에 답니다. 그림 높이는 `--content-h`의 58%까지입니다.

그림 한 장만 있는 슬라이드는 클래스가 필요 없습니다(기본 규칙 참고). figure-caption과 diagram-top은 figure slot 클래스입니다. 슬라이드 작성 단계에서 클래스 없음, figure-caption, diagram-top 중 하나를 고르고, 그 선택이 그림 작성 시점의 크기 예산을 정합니다. 그림 크기를 직접 제한할 때는 `--content-h`(제목 없는 슬라이드의 내부 높이, 592px)를 기준으로 계산합니다. vh는 브라우저 창 기준이라 슬라이드 높이와 어긋납니다.

### 8. 인용 한 줄 (quote)

`<!-- _class: quote -->`

blockquote 하나를 상자도 따옴표 글리프도 없이 크게 띄웁니다. 문단이 둘 이상이면 마지막 문단을 출처 줄로 작고 옅게 씁니다.

### 9. 목차 (toc)

`<!-- _class: toc -->`

h3가 묶음 이름, 그 아래 ul 항목이 한 줄씩입니다. 항목 끝의 인라인 코드(`` `12` ``)가 오른쪽 페이지 번호가 됩니다. minimal은 한 열로만 놓습니다.

### 10. 참고문헌 (references)

`<!-- _class: references -->`

`engine/scripts/generate-citation-map.js`가 만듭니다. 본문보다 작은 글자로 씁니다.

### 11. 배경 사진 위 흰 글자 (bg-dark)

`<!-- _class: title bg-dark -->` 또는 `<!-- _class: divider bg-dark -->`

전면 배경은 Marp의 `![bg]`가 그리고 bg-dark는 글자만 흰색으로 돌립니다. 사진은 `![bg brightness:0.45](images/figures/f00.jpg)`처럼 Marp의 brightness 필터로 어둡게 합니다. marp-core가 이 section 배경을 `!important`로 투명하게 고정하므로 CSS 가림막은 깔 수 없습니다.

### 12. 자동 축소 (no-shrink)

콘텐츠가 슬라이드를 넘치면 엔진이 최소 65%까지 줄입니다. title, divider에는 적용되지 않습니다. 특정 슬라이드에서 끄려면 `<!-- _class: no-shrink -->`를 씁니다.

보조 클래스: `.mono`(D2Coding).

## minimal에 없는 레이아웃

아래 모양이 필요해 보이면 클래스 대신 다른 방법을 씁니다. 대칭 목록을 채우게 만드는 레이아웃은 두지 않습니다.

- 숫자 몇 개 강조: 표나 statement 슬라이드
- 텍스트와 그림 나란히: 그림 슬라이드에 figure-caption이나 diagram-top
- 2x2 칸, 타임라인, 단계 흐름, 세 기둥: `diagram` 스킬로 그린 그림
- 번호 단계: 일반 `ol`
- 그림 세 장 이상: 한 장의 그림으로 합침

## minimal-dark

새 덱의 기본 테마이고 `theme: minimal-dark` 한 줄로 고릅니다. 밝은 버전은 `theme: minimal`입니다. 레이아웃, 글꼴, 간격은 minimal과 같고 색 토큰만 바뀝니다. 바탕은 거의 검정, 글자는 거의 흰색이고 `mark`, `bad`, `good`은 같은 뜻을 유지한 채 어두운 바탕에서 읽히도록 밝게 조정됩니다.

그림은 이렇게 맞춥니다.

- `diagram` 스킬로 그리는 SVG는 `themes/minimal/diagram-tokens.json`의 팔레트만 씁니다. 린터에 `--tokens`로 이 파일을 넘깁니다.
- `brand`(`brand/pale`, `brand/ink`)는 덱이 소개하는 플랫폼에 속한 모든 것의 주황입니다. `brand/pale`은 채움, `brand/ink`는 흰 바탕과 pale 채움 위에서 읽히는 글자용 진한 주황이고 `brand` 자체는 선과 도형에만 쓰고 그 위에 글자를 얹지 않습니다(검은 글자는 밝은 테마에서만 읽히고, 흰 글자는 대비가 2.5 대 1입니다).
- `vendor`(`vendor/pale`)는 제3자 검증자와 외부 구성요소의 남보라 계열 파랑입니다. `mark`의 파랑과 색상이 달라서 같은 그림에서 강조와 겹치지 않습니다.
- 엔진이 SVG를 인라인으로 넣으므로 minimal-dark는 이 팔레트의 색을 하나씩 어두운 쪽 토큰으로 바꿉니다. 검은 상자는 밝은 상자가 되고 흰색은 바탕색이 됩니다. 같은 그림 파일을 두 테마에서 그대로 씁니다.
- `currentColor`를 쓴 그림은 글자색을 따라갑니다.
- 팔레트 밖의 색과 사진(래스터 이미지)은 바뀌지 않습니다.

## bai-flat에만 있는 클래스

기존 덱을 고칠 때만 씁니다. minimal에는 없습니다.

- `swot`: 3x3 표를 사분면 색으로 칠한 SWOT 표
- `highlight-boxes`: h3를 색 띠 상자로 그리는 강조 상자, `--hbox-color-N`으로 띠 색 지정
- `appendix`: 상단 바를 파랑으로 바꿔 부록 구간을 표시
- `end-product-list`(색 번호 배지 포함), `ep1-text` 같은 강조색 유틸리티
- minimal에서 뺀 레이아웃: `three-col`, `side-by-side`, `figure-center`, `split-statement`, `focus`, `four-box`, `big-numbers`, `timeline`, `.check-list`, `.image-stack`, `.image-roll`
- 진행 막대: bai-flat에서만 보이고 minimal은 숨깁니다

## 빌드

```
make html DIR=presentations/pNNN     # HTML
make pdf  DIR=presentations/pNNN     # PDF
make html-wl DIR=presentations/pNNN  # whitelabel HTML
make pdf-wl  DIR=presentations/pNNN  # whitelabel PDF
```

`THEME=<이름>`을 주면 front matter보다 우선합니다.
