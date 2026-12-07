# 레이아웃 가이드

## 테마

새 덱은 `minimal` 테마를 씁니다. 첫 섹션 파일(`sections/00.md`) front matter에 `theme: minimal`을 적습니다. `make`는 `THEME`를 따로 주지 않으면 이 front matter 값을 읽고, 값이 없으면 `minimal`로 빌드합니다.

`bai-flat`은 기존 덱(p001부터 p017까지)이 쓰는 테마이고 그대로 둡니다. 기존 덱의 front matter가 `theme: bai-flat`이라 기본 빌드에서 자동으로 bai-flat이 잡힙니다.

| | minimal | bai-flat |
|---|---|---|
| 슬라이드 제목(h2) | 선택. 없으면 본문이 위 여백부터 시작 | 상단 주황 바 고정 |
| 장식 | 없음. 페이지 번호와 `header:` 문자열만 아래 여백에 작게 | 로고, 페이지 번호 박스, 진행 막대 |
| 색 | 의미가 있을 때만: `mark`, `bad`, `good` | 브랜드 주황과 여러 강조색 |
| 글꼴 | Pretendard Variable, 코드는 D2Coding | Inter Display, Pretendard, D2Coding |

글꼴 파일과 OFL 라이선스 전문은 저장소 `fonts/`에 있고 두 테마 모두 `themes/<테마>/fonts` 링크로 읽습니다. CDN을 쓰지 않으므로 PDF 빌드가 오프라인에서도 같은 글꼴로 나옵니다.

아래 설명은 minimal 기준입니다. bai-flat에만 있는 클래스는 마지막 절에 모았습니다.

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

h1 제목, h2 부제, 문단 하나로 발표자와 날짜를 씁니다.

### 3. 구분 슬라이드 (divider)

`<!-- _class: divider -->`

h1 하나만 씁니다. 부제는 제목에 없는 맥락이 있을 때만 h2로 답니다.

### 4. 한 문장 슬라이드 (statement)

`<!-- _class: statement -->`

한 줄에서 네 줄까지의 짧은 문장을 가운데에 크게 띄웁니다. 문단마다 한 줄입니다. 강조할 말은 `<span class="mark">`로 감쌉니다.

### 5. 2단 분할 (two-col)

`<!-- _class: two-col -->`

명시적 `<div>` 두 개가 좌우 열입니다. h2가 있으면 두 열 위에 걸칩니다. 비율: `<style scoped>section { --cols: 1fr 2fr; }</style>`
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

### 6. 3단 분할 (three-col)

`<!-- _class: three-col -->`

two-col과 같은 방식으로 `<div>` 세 개를 씁니다. 비율은 `--cols: 2fr 1fr 1fr`.

### 7. 좌우 텍스트와 그림 (side-by-side)

`<!-- _class: side-by-side right-image -->` 또는 `left-image`

텍스트는 `<div>`, 그림은 `<div class="image">`로 감쌉니다. 그림은 열 높이에 맞춰 줄어듭니다. 비율 기본값은 `1fr 1fr`이고 `--cols`로 바꿉니다.
```
<div>

- 텍스트 내용

</div>
<div class="image">

![alt](images/figures/f00.svg)

</div>
```

### 8. 그림 한 장 (figure-center)

`<!-- _class: figure-center -->`

그림 하나가 남은 영역을 다 채웁니다. 그림 문단 하나뿐인 슬라이드는 클래스 없이도 같게 그려지므로, 이 클래스는 그림 단계에서 크기 예산을 정하는 표식 역할을 합니다.

### 9. 그림 한 장과 캡션 (figure-caption)

`<!-- _class: figure-caption -->`

그림 다음 문단이 캡션이고 그림은 캡션 자리를 뺀 영역을 채웁니다.

### 10. 그림 위, 불릿 아래 (diagram-top)

`<!-- _class: diagram-top -->`

넓고 낮은 그림(흐름, 타임라인)을 위에 두고 불릿 두세 개를 아래에 답니다. 그림 높이는 `--content-h`의 58%까지입니다.

figure-center, figure-caption, diagram-top은 figure slot 클래스입니다. 슬라이드 작성 단계에서 하나를 고르고, 그 선택이 그림 작성 시점의 크기 예산을 정합니다. 그림 크기를 직접 제한할 때는 `--content-h`(제목 없는 슬라이드의 내부 높이, 592px)를 기준으로 계산합니다. vh는 브라우저 창 기준이라 슬라이드 높이와 어긋납니다.

### 11. 인용 한 줄 (quote)

`<!-- _class: quote -->`

blockquote 하나를 상자도 따옴표 글리프도 없이 크게 띄웁니다. 문단이 둘 이상이면 마지막 문단을 출처 줄로 작고 옅게 씁니다.

### 12. 두 열과 결론 한 줄 (split-statement)

`<!-- _class: split-statement -->`

`<div>` 두 개가 위쪽 두 열이고 뒤에 오는 blockquote가 아래 전체 너비 결론 줄입니다. 결론은 굵은 윗선 하나로 가릅니다.

### 13. 한 문장과 체크리스트 (focus)

`<!-- _class: focus -->`

blockquote가 위쪽 큰 문장, ul이 아래 2열 체크 항목입니다.

### 14. 번호형 단계 (end-product-list)

`<!-- _class: end-product-list -->`

ol 항목 왼쪽에 01, 02 형태의 큰 회색 번호를 답니다. 색 배지는 없습니다.

### 15. 2x2 칸 (four-box)

`<!-- _class: four-box -->`

ul이나 ol의 네 항목을 가는 선으로 나눈 2x2 칸에 넣습니다. 항목 첫머리의 `<b>`가 칸 제목입니다.

### 16. 큰 숫자 (big-numbers)

`<!-- _class: big-numbers -->`

`div.metrics` 안에 `div.metric`을 두세 개 넣고 각각 `div.number`와 `div.caption`을 둡니다.
```
<div class="metrics">
<div class="metric">
<div class="number">94%</div>
<div class="caption">hit rate</div>
</div>
</div>
```

### 17. 타임라인 (timeline)

`<!-- _class: timeline -->`

ul 항목을 왼쪽에서 오른쪽으로 한 줄 선 위에 놓습니다. 항목 안 줄바꿈은 `<br>`로 넣습니다.

### 18. 목차 (toc)

`<!-- _class: toc -->`

h3가 묶음 이름, 그 아래 ul 항목이 한 줄씩입니다. 항목 끝의 인라인 코드(`` `12` ``)가 오른쪽 페이지 번호가 됩니다. minimal은 한 열로만 놓습니다.

### 19. 참고문헌 (references)

`<!-- _class: references -->`

`engine/scripts/generate-citation-map.js`가 만듭니다. 본문보다 작은 글자로 씁니다.

### 20. 배경 사진 위 흰 글자 (bg-dark)

`<!-- _class: title bg-dark -->` 또는 `<!-- _class: divider bg-dark -->`

전면 배경은 Marp의 `![bg]`가 그리고 bg-dark는 글자만 흰색으로 돌립니다. 사진은 `![bg brightness:0.45](images/figures/f00.jpg)`처럼 Marp의 brightness 필터로 어둡게 합니다. marp-core가 이 section 배경을 `!important`로 투명하게 고정하므로 CSS 가림막은 깔 수 없습니다.

### 21. 자동 축소 (no-shrink)

콘텐츠가 슬라이드를 넘치면 엔진이 최소 65%까지 줄입니다. title, divider에는 적용되지 않습니다. 특정 슬라이드에서 끄려면 `<!-- _class: no-shrink -->`를 씁니다.

보조 클래스: `.check-list`(ul 표식을 체크 표시로), `.image-stack`과 `.image-roll`(그림 여러 장을 세로나 가로로), `.mono`(D2Coding).

## bai-flat에만 있는 클래스

기존 덱을 고칠 때만 씁니다. minimal에서는 장식이거나 의미 없는 색이라 뺐습니다.

- `swot`: 3x3 표를 사분면 색으로 칠한 SWOT 표
- `highlight-boxes`: h3를 색 띠 상자로 그리는 강조 상자, `--hbox-color-N`으로 띠 색 지정
- `appendix`: 상단 바를 파랑으로 바꿔 부록 구간을 표시
- `end-product-list`의 색 번호 배지, `ep1-text` 같은 강조색 유틸리티
- 진행 막대: bai-flat에서만 보이고 minimal은 숨깁니다

## 빌드

```
make html DIR=presentations/pNNN     # HTML
make pdf  DIR=presentations/pNNN     # PDF
make html-wl DIR=presentations/pNNN  # whitelabel HTML
make pdf-wl  DIR=presentations/pNNN  # whitelabel PDF
```

`THEME=<이름>`을 주면 front matter보다 우선합니다.
