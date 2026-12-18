# Sudoku

Teknik tabanlı zorluk derecelendirmesi yapan, tamamen statik ve çevrimdışı çalışan küçük bir Sudoku. Vanilla TypeScript + Vite; çerçeve yok.

![Mobil, oyun ortası](.shots/mobil-390-2-oyun-ortasi-notlar.png)

## Özellikler

- **Tek çözüm garantisi:** üretici her hücre silişinden sonra çözüm sayısını (limit 2) sayar; tek değilse silmeyi geri alır.
- **Gerçek zorluk:** Kolay / Orta / Zor / Usta, ipucu sayısına göre değil, çözmek için gereken **tekniğe** göre belirlenir (aşağıda).
- **Günün bulmacası:** yerel tarihten türetilen tohumla (FNV-1a → mulberry32) üretilir; herkes aynı gün aynı tahtayı görür. Zorluk haftanın gününe göre döner.
- Not (kalem) modu, geri al / yinele, silgi, seçili rakamın ve satır/sütun/kutunun vurgusu, kalan rakam sayacı.
- **İpucu:** bir sonraki mantıklı yerleştirmeyi yapar ve kısa Türkçe açıklar ("Bu kutuda 7 yalnızca bu hücreye girebilir."). Kullanılan ipucu sayılır.
- Hata gösterimi: kapalı ya da yalnızca **kural çakışması** (varsayılan). Doğru cevap ele verilmez.
- Süre sayacı sekme gizlenince durur; bitiş ekranı; zorluk başına en iyi süre (ipucusuz çözümler).
- Otomatik kayıt (`localStorage`, `sudoku-v1` şeması); yenilemede oyun kaldığı yerden devam eder.
- Klavye: `1–9`, oklar, `Backspace/Delete`, `N` (not modu), `Shift+rakam` (tek seferlik not), `Ctrl+Z` / `Ctrl+Y`. Dokunmatik: alttaki rakam takımı.
- Erişilebilirlik: `role="grid"`, hücre başına `aria-label` ("Satır 3, sütun 5, boş"), görünür odak, `prefers-reduced-motion`, AA kontrast.

## Çalıştırma

```sh
npm ci
npm run dev        # geliştirme sunucusu
npm run build      # dist/ (göreli yollar: base './')
npm run preview    # derlenmiş sürümü önizle
```

## Test ve kalite

```sh
npm test           # vitest: çözücü, mantıksal çözücü, üretici, ipucu, kayıt şeması
npm run lint       # eslint + typescript-eslint
npm run typecheck  # tsc --noEmit
```

Üretici testleri her zorlukta 20 bulmaca üretir ve hepsinin tek çözümlü, geçerli ve doğru dereceli olduğunu doğrular (yerelde toplam ~6 sn). CI (`.github/workflows/ci.yml`) her push ve PR'da lint, typecheck, test ve build çalıştırır; action'lar commit SHA'sına sabitlenmiştir.

## Mimari

```
src/
  core/            saf mantık, DOM yok
    board.ts       81 hücrelik düz dizi, birimler, komşular, aday maskeleri
    solver.ts      bit maskeli backtracking + MRV; countSolutions(limit)
    logic.ts       teknik tabanlı çözücü + ipucu üretimi
    grader.ts      gereken en zor tekniğe göre zorluk
    generator.ts   tohumlu üretim, günün bulmacası
    game.ts        oyun durumu, hamleler, geri al/yinele kayıtları
    rng.ts         mulberry32 + FNV-1a
  ui/              DOM: tahta görünümü, olaylar, süre, worker istemcisi
  storage.ts       sürümlü, doğrulayan localStorage katmanı
  worker.ts        üretimi ana iş parçacığından ayıran Web Worker
```

### Zorluk nasıl belirleniyor?

`logic.ts` bulmacayı insan gibi, tahmin yapmadan çözer ve her adımda **en kolay** uygulanabilir tekniği seçer. Çözüm boyunca kullanılan en zor teknik bulmacanın seviyesidir:

| Zorluk | Gereken teknikler |
| ------ | ----------------- |
| Kolay  | tek aday (naked single), gizli tek (hidden single) |
| Orta   | + açık ikili (naked pair), işaretleme (pointing) |
| Zor    | + kutu-çizgi eleme (claiming), gizli ikili, açık üçlü |
| Usta   | X-Wing, XY-Wing ya da bu tekniklerle çözülemeyen (tahmin gerektiren) — yine de tek çözümlü |

Üretici Kolay/Orta/Zor için silme sırasında bulmacanın hedef tekniklerle çözülebilir kaldığını da kontrol eder; sonunda tam olarak hedef seviyede değilse aynı PRNG ile yeniden dener. Bu yüzden aynı tohum her zaman aynı bulmacayı verir.

## Kararlar

- **Dış bağımlılık yok.** Çalışma zamanında hiçbir dış istek yapılmaz: CDN, Google Fonts, analitik, çerez yok. Fontlar (`@fontsource/syne` 800, `@fontsource/jetbrains-mono` 400/700) paket içinden self-host edilir; yalnızca latin + latin-ext woff2 alt kümeleri alınır.
- **Sıkı CSP uyumu.** Satır içi `<script>`, `style` niteliği, `eval` yok. Derleme `default-src 'none'; script-src 'self'; style-src 'self' …` CSP meta etiketi ekler. Worker aynı origin'den ayrı bir dosyadır (blob/inline değil). `frame-ancestors` meta ile verilemediğinden barındıran sunucunun başlığına bırakılmıştır.
- **Göreli yollar** (`base: './'`): `dist/` herhangi bir alt yoldan, ör. `/games/sudoku/` altında iframe içinde çalışır.
- **Oyuncu rakamları soluk bej**, verilenler kalın açık renk; kırmızı yalnızca seçim, çakışma ve vurgu için ayrılmıştır, böylece hata rengiyle karışmaz.
- **En iyi süre yalnızca ipucusuz çözümlerde** kaydedilir.
- İpucu, oyuncunun yanlış bir rakamı varsa önce onu işaret eder (doğru değeri vermeden).
- Tek kayıt yuvası: yeni oyun başlatmak mevcut oyunu siler (ilerleme varsa ikinci basışla onay istenir).

## Boyut

`dist/` toplam ≈124 KB (JS 24 KB + worker 9 KB, CSS 9 KB, fontlar ≈78 KB).
