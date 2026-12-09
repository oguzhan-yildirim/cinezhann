# cinezhann

**Durağan görselleri kodla hareketli videoya çeviren açık kaynak araç seti.** Nano Banana 3 bir görseli katmanlara
ayırır (arka plan, nesneler, canlı yazı); three.js tabanlı 2.5D motor kamerayı ve her katmanı zamanın saf
fonksiyonu olarak hareket ettirir; headless Chrome kareleri yakalar, ffmpeg -14 LUFS sesle MP4 yazar.
Claude Code, Gemini CLI, Cursor gibi ajanlar için bir skill olarak da, elle komut satırından da kullanılır.

[English](README.en.md)

![akış](docs/pipeline.svg)

## Ne yapar

- **Katmanlara ayırma:** `nb3.py decompose` görseli arka plan + nesne katmanlarına böler (arkada kalan alan doldurulur).
  `nb3.py svg` afiş ve kapak gibi yazılı görsellerde isimli katmanlar ve **canlı yazı** verir; yazı motor tarafından
  keskin şekilde yeniden çizilir.
- **2.5D sahne:** her katman derinliğine göre bir düzleme yerleşir; kamera hareketi (push-in, pan, orbit, crane,
  dolly-zoom, anahtar kareler) gerçek paralaks üretir. Kenar görünmesin diye taşma payı otomatik hesaplanır.
- **Katman hareketi:** float, sway, drift, wiggle, enter/exit, pop, rise, typewriter, flicker, rack focus ve daha fazlası.
- **Atmosfer:** derinliğe göre pus, alan derinliği bulanıklığı, toz/kar/kıvılcım/yağmur/ateşböceği parçacıkları,
  renk düzeltme, vinyet, grain, hareket bulanıklığı.
- **Biçimler:** 16:9, 9:16, 1:1, 4:5; dikey kırpmada `reframe` ile özne ortada kalır.
- **Ses:** müzik + seslendirme + zamanlı efektler, seslendirmede müziği kısma, -14 LUFS / -1 dBTP mastering.
- **Kalite kontrol:** süre, siyah kare, donmuş görüntü ve ses seviyesi kontrolü.
- **Deterministik:** Nano Banana 3 seed almaz; her sonuç diske kaydedilir ve bir daha istenmez. Render yalnızca
  kayıtlı dosyalardan yapılır, aynı `scene.json` her seferinde aynı videoyu verir.

## Kurulum

Gerekenler: Node 22+, Python 3.9+, ffmpeg, Google Chrome.

```bash
git clone https://github.com/<hesap>/cinezhann ~/.claude/skills/cinezhann   # Claude Code skill olarak
pip install -r ~/.claude/skills/cinezhann/requirements.txt
export GEMINI_API_KEY=...        # Nano Banana 3, ücretli katman (ya da GOOGLE_CLOUD_PROJECT + gcloud girişi)
```

Ajanla: "bu fotoğrafı katmanlara ayırıp 8 saniyelik bir parallax video yap" demen yeterli.

## Elle kullanım

```bash
K=~/.claude/skills/cinezhann/scripts
python3 $K/init_project.py dag-videosu --format 16:9
cd dag-videosu
python3 $K/nb3.py generate --prompt "sisli dağlar, önde tek bir çam, gün batımı" --out sources/s1.png
python3 $K/nb3.py decompose --image sources/s1.png --out layers/s1
python3 $K/layers.py analyze layers/s1 && python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 6 --camera push-in
python3 $K/make.py stills .        # temas sayfası
python3 $K/make.py serve .         # tarayıcıda canlı önizleme
python3 $K/make.py draft .         # yarım boy taslak
python3 $K/make.py final . --format 9:16
```

API anahtarı olmadan denemek için: `python3 examples/demo/make_layers.py <proje>/layers` aynı biçimde örnek katmanlar çizer.

## Yapı

```
SKILL.md            ajanın iş akışı (Claude Code / Cursor)
AGENTS.md, GEMINI.md diğer ajanlar için giriş
scripts/nb3.py      Nano Banana 3: generate, decompose, svg, isolate, plate, upscale (önbellekli)
scripts/layers.py   katman analizi, SVG ayırma, temas sayfası, sahne taslağı
scripts/capture.mjs headless Chrome ile deterministik kare yakalama → ffmpeg
scripts/make.py     stills / draft / final / serve
scripts/audio.py    miks ve -14 LUFS mastering
scripts/qc.py       kalite kontrol
engine/             three.js 2.5D motoru (proje klasörüne kopyalanır)
references/         sahne biçimi, hareket rehberi, Nano Banana 3 notları
```

## Teşekkür

İş akışı, deterministik render sözleşmesi (`window.READY` / `window.captureFrame`), -14 LUFS mastering ve "önce göster,
sonra sor" ilkesi Sarp Yıldız'ın [cinecode](https://github.com/sarpstar/cinecode) projesinden (MIT) esinlenmiştir.
Kod bu proje için yeniden yazılmıştır. three.js MIT lisanslıdır (`engine/vendor/THREE-LICENSE`).

## Lisans

MIT
