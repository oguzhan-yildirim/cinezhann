# cinezhann

**Durağan görselleri kodla hareketli videoya çeviren açık kaynak araç seti.** Nano Banana 3 bir görseli katmanlara
ayırır (arka plan, nesneler, canlı yazı) ve derinlik haritasını çizer; three.js tabanlı 2.5D motor kamerayı bu
kabartmanın üzerinde, her katmanı da zamanın saf fonksiyonu olarak hareket ettirir; headless Chrome kareleri
yakalar, ffmpeg -14 LUFS sesle MP4 yazar. Claude Code, Gemini CLI, Cursor gibi ajanlar için bir skill olarak da,
elle komut satırından da kullanılır.

[English](README.en.md)

![örnek video](docs/valley.webp)

Bu video tek bir görselden çıktı: Nano Banana 3'ün verdiği temiz arka plan, dört nesne katmanı ve bir derinlik
haritası. Dosyaların hepsi `examples/valley` içinde.

![katmanlar](docs/valley-layers.jpg)

![akış](docs/pipeline.svg)

## Ne yapar

- **Katmanlara ayırma:** `nb3.py decompose` görseli arka plan + nesne katmanlarına böler (arkada kalan alan doldurulur).
  `nb3.py svg` afiş ve kapak gibi yazılı görsellerde isimli katmanlar ve **canlı yazı** verir; yazı motor tarafından
  keskin şekilde yeniden çizilir.
- **Kabartma:** arka plana bir derinlik haritası verince düz bir kart olmaktan çıkar. Kamera kayarken yakındaki zemin
  uzaktaki tepelerden daha çok kayar; pus ve alan derinliği de noktası noktasına bu haritayı izler. Zemine basan
  nesneler (`ground`) kabartmaya bağlanır, çimenin üstünde kaymaz.
- **API anahtarı şart değil:** katmanları Gemini uygulamasında üretip indirirsen `layers.py import` hangisinin arka
  plan, hangisinin nesne, hangisinin derinlik haritası olduğunu içeriğinden anlar.
- **2.5D sahne:** her katman derinliğine göre yerleşir; kamera hareketi (push-in, pan, orbit, crane, dolly-zoom,
  anahtar kareler) gerçek paralaks üretir. Kenar görünmesin diye taşma payı köşe ışınlarından hesaplanır.
- **Katman hareketi:** float, sway, drift, wiggle, enter/exit, pop, rise, typewriter, flicker, rack focus ve daha fazlası.
- **Atmosfer:** derinliğe göre pus, alan derinliği bulanıklığı, toz/kar/kıvılcım/yağmur/ateşböceği parçacıkları,
  renk düzeltme, vinyet, grain, hareket bulanıklığı, siyahtan açılış ve siyaha kapanış.
- **Biçimler:** 16:9, 9:16, 1:1, 4:5; dikey kırpmada `reframe` ile özne ortada kalır.
- **Ses:** müzik + seslendirme + zamanlı efektler, seslendirmede müziği kısma, -14 LUFS / -1 dBTP mastering.
- **Kalite kontrol:** süre, siyah kare, donmuş görüntü ve ses seviyesi kontrolü.
- **Deterministik:** Nano Banana 3 seed almaz; her sonuç diske kaydedilir ve bir daha istenmez. Render yalnızca
  kayıtlı dosyalardan yapılır, aynı `scene.json` her seferinde aynı videoyu verir.

## Bir dakikada dene

Gerekenler: Node 22+, Python 3.9+, ffmpeg, Google Chrome. Bu deneme için API anahtarı gerekmez.

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
python3 scripts/init_project.py ~/vadi --example valley     # hazır örnek proje
python3 scripts/make.py draft ~/vadi                        # ~/vadi/renders/draft-v1.mp4
python3 scripts/make.py final ~/vadi --format 9:16          # ~/vadi/valley-9x16.mp4
```

Sonra `~/vadi/scene.json` içinde bir sayıyı değiştirip yeniden render al: kameranın `keys` değerleri, `relief`,
katmanların `motion` listesi. `python3 scripts/make.py serve ~/vadi` tarayıcıda canlı önizleme açar.

## Ajan skill'i olarak

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Ajana "bu fotoğrafı katmanlara ayırıp 8 saniyelik bir parallax video yap" demen yeterli. İş akışı `SKILL.md` içinde.

## Kendi görselinle: API anahtarıyla

```bash
export GEMINI_API_KEY=...        # Nano Banana 3, ücretli katman (ya da GOOGLE_CLOUD_PROJECT + gcloud girişi)
K=~/.claude/skills/cinezhann/scripts
python3 $K/init_project.py dag-videosu --format 16:9
cd dag-videosu
python3 $K/nb3.py generate --prompt "sisli dağlar, önde tek bir çam, gün batımı" --out sources/s1.png
python3 $K/nb3.py decompose --image sources/s1.png --out layers/s1
python3 $K/nb3.py depth --image layers/s1/layer_00.png --out layers/s1/depth.png
python3 $K/layers.py analyze layers/s1 && python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 6 --camera push-in
python3 $K/make.py stills .        # temas sayfası
python3 $K/make.py serve .         # tarayıcıda canlı önizleme
python3 $K/make.py draft .         # yarım boy taslak
python3 $K/make.py final . --format 9:16
```

## Kendi görselinle: API anahtarı olmadan

Aynı model Gemini uygulamasında da çalışıyor. Oradan kaydettiğin görselleri araç seti içeri alır:

1. Gemini'de görseli üret ya da yükle.
2. Katmanları iste (`nb3.py decompose` ile aynı istem):
   > Decompose the layers in this image. Return the clean background plate first (with the area behind every
   > object filled in), then one transparent RGBA layer per foreground object, ordered from farthest to nearest.
   > Keep every layer at the full canvas size of the input, aligned to it.
3. Aynı sohbette derinlik haritasını iste:
   > Generate a depth map of the clean background plate you returned (the first image of your last answer). Same
   > full canvas size and framing, pixel-aligned with it. Grayscale only: white = nearest to the camera, black =
   > farthest (sky). Smooth continuous gradients that follow the terrain from the distant mountains to the near
   > ground, no outlines, no texture detail, no text.
4. Bütün görselleri tam boy indirip boş bir klasöre koy. Aynı cevaptaki görseller aynı dosya adıyla iner; bazı
   tarayıcılar numara ekler, bazıları öncekinin üzerine yazar. Klasörde hepsinin olduğuna bak.
5. İçeri al ve sahneyi kur:

```bash
python3 $K/init_project.py dag-videosu && cd dag-videosu
python3 $K/layers.py import layers/s1 ~/Downloads/gemini-katmanlar
python3 $K/layers.py sheet layers/s1
python3 $K/layers.py scene scene.json --shot s1 --layers layers/s1 --duration 8
python3 $K/make.py stills . && python3 $K/make.py draft .
```

Elinde derinlik haritası yoksa `layers.py groundplane layers/s1 --horizon 0.5` düz bir zemin haritası çizer.
`examples/demo` ise hiç yapay zekâ görseli kullanmadan, çizilmiş katmanlarla aynı hattı dener
(`init_project.py deneme --example demo`).

## Yapı

```
SKILL.md            ajanın iş akışı (Claude Code / Cursor)
AGENTS.md, GEMINI.md diğer ajanlar için giriş
scripts/nb3.py      Nano Banana 3: generate, decompose, svg, isolate, plate, depth, upscale (önbellekli)
scripts/layers.py   import (Gemini uygulamasından), katman analizi, SVG ayırma, temas sayfası, sahne taslağı
scripts/capture.mjs headless Chrome ile deterministik kare yakalama → ffmpeg
scripts/make.py     stills / draft / final / serve
scripts/audio.py    miks ve -14 LUFS mastering
scripts/qc.py       kalite kontrol
engine/             three.js 2.5D motoru (proje klasörüne kopyalanır); motion.js saf matematik, testli
examples/           valley (gerçek Nano Banana 3 katmanları), demo (çizilmiş katmanlar)
references/         sahne biçimi, hareket rehberi, Nano Banana 3 notları
tests/              python3 -m unittest discover -s tests
```

## Yapay zekâ görselleri hakkında

Nano Banana çıktıları görünmez SynthID filigranı ve C2PA içerik kimliği taşır. Araçlar dosyaları bayt bayt kopyalar,
kimlik katman dosyalarında kalır. Render edilen video yeni bir dosyadır; yapay zekâ görselinden üretilmiş bir videoyu
platformun istediği yerde öyle etiketle. `examples/valley` içindeki görsellerin kaynağı o klasörün README'sinde yazılı.

## Teşekkür

İş akışı, deterministik render sözleşmesi (`window.READY` / `window.captureFrame`), -14 LUFS mastering ve "önce göster,
sonra sor" ilkesi Sarp Yıldız'ın [cinecode](https://github.com/sarpstar/cinecode) projesinden (MIT) esinlenmiştir.
Kod bu proje için yeniden yazılmıştır. three.js MIT lisanslıdır (`engine/vendor/THREE-LICENSE`). Örnekteki yazı tipi
Inter, SIL Open Font License 1.1 ile dağıtılır (`examples/valley/fonts/OFL.txt`).

## Lisans

MIT
