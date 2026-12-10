# cinezhann

**Nano Banana 3 görsellerinden kodla kısa kesme kağıt filmler yapan açık kaynak araç seti.** Model her mekânı
çizip katmanlara ayırır, karakterlerin poz sayfalarını ve nesne sayfalarını çizer. Parçalar kesilir; tek bir
`film.js` onları plan plan, zamanın saf fonksiyonu olarak, three.js üzerinde üst üste duran kağıt tabakalarda
oynatır. Filmin sesi de aynı işaret noktalarına göre aynı dosyada yazılır. Headless Chrome kareleri çıkarır, ffmpeg
-14 LUFS'a ayarlanmış sesle MP4 yazar. Claude Code, Gemini CLI, Cursor gibi ajanlar için skill olarak da, elle de
kullanılır.

[English](README.en.md)

![Örnek film: Simit](docs/simit.webp)

**Simit** (21 sn, `examples/simit`): sabah vapurunda bir martı bir yolcunun simidini kapar. Filmdeki her görsel bir
Nano Banana 3 katmanı ya da pozu; `examples/simit/film.js` filmin kendisi: iki mekân, altı plan, her parçanın her
planda ne yaptığı ve ses.

![altı plan](docs/simit-shots.jpg)

**Sinek** (20 sn, `examples/sinek`, Karagöz üslubu): uyuyan kayıkçının burnuna sinek konar; komşusu sineği kovalarken
kayıkçıya vurur, kafayı yiyip perdeden uçar; sinek yine buruna konar. Mekân, iki karakterin onar pozu ve aksesuarlar
Nano Banana 3'ten; film önce `art.py stand-ins` ile yer tutucularla yazıldı, resimler sonra aynı adlarla geldi.

![Sinek'in altı planı](docs/sinek-shots.jpg)

## Bir film nasıl yapılır

```
brif ─► sahne akışı ─► Nano Banana 3: katmanlara ayrılmış mekânlar, poz sayfaları, nesne sayfaları
     ─► pieces.py (nerede durduğunu bilen parçalar) ─► film.js (mekânlar, planlar, act(), sound())
     ─► make.py stills ─► make.py animatic ─► make.py draft ─► make.py final [--format 9:16] ─► formats.py save
```

- **Katmanlardan mekân.** Bir mekân, uzaktan yakına katmanlara ayrılmış tek bir görsel. Her katman görseldeki yerinde
  duran bir parça olur, kendi tabakasında; kamera hareket edince tabakalar birbirinin önünden kayar.
- **Poz sayfalarından karakter.** "Aynı martı, üç ayakta duruş pozu" ve "önceki sayfadaki martının aynısı, uçarken,
  beş poz" istekleri, poz değişince boyu ve ayağı kaymayan bir oyuncu kadrosu verir. Pivotlar, bağlı parçalar
  (kolda el, bardakta buhar), bükülme ve dalga ağları, ezilip uzama.
- **Planlar kod.** `act($, cam, t, T)` her parçayı ve kamerayı zamanın fonksiyonu olarak kurar: hazırlık hareketi,
  hedefi aşıp geri dönme, yay, karakterler ikişer karede, yollar, tohumlu gürültü. Her kare tek başına çizilebilir,
  aynı film her seferinde aynı videoyu verir.
- **Gerçek bir kamera.** Dolly, zoom, yörünge, yükselme, pan, odak ve alan derinliği, el kamerası, planlar arasında
  hızlı savrulma (whip) ve geçiş, bir de geri çekilip görselin nasıl kurulduğunu gösteren tabaka görünümü.
- **Harf harf yazı.** Başlıklar ve etiketler harf harf ya da kelime kelime gelir, filmin kendi yazı tipiyle, camın
  üstünde (`screen: true`) ya da dünyanın içinde.
- **Ses filmin içinde yazılır.** `sound(S)` tonları, tohumlu gürültüyü, telli çalgı seslerini ve ses kayıtlarını
  (`S.sample`) resimle aynı işaret sabitlerine, ortak bir mekân yankısına yerleştirir; `make.py` sesi resimle birlikte
  çıkarır ve -14 LUFS / -1 dBTP'ye ayarlar.
- **Seslendirme ve altyazı.** `voice.py` metni Gemini TTS (30 ses, okuma tarzı düz cümleyle) ya da ElevenLabs ile
  seslendirir, kulakla seçmen için sesleri dinletir, sese filmin kendi işlemesini verir (yakın, radyo, telefon,
  bant, megafon; kuru, oda, salon, sokak), her cümlede müziği kısar, filme kelime kelime altyazı basar ve
  yükleme için SRT yazar.
- **36 stil, Nano Banana 3 için yazılmış.** `styles.py` her stili çalışır hâlde verir: modelin o malzemeyi nasıl
  çizeceği, rolleriyle palet, açık lisanslı yazı tipi (Türkçe harfleri denetlenerek, lisansıyla indirilir), motorun
  görünümü (gren, vinyet, kâğıt, renk, gölge, kesik animasyonun "ikişerli" kare tutuşu), kamera ve hareket dili,
  ses paleti (tempo, usul, makam ya da dizi, çalgılar). Dokuzu Türk geleneğinden: Karagöz, minyatür, ebru, çini,
  kilim, Yeşilçam afişi, eski kartpostal, kahvehane resmi, tezhip. `init_project.py --style` projeyi o stille
  kurar ve sırasıyla gönderilecek istemleri (stil denemesi, set, katmanlar, poz sayfaları, nesne sayfası)
  `art/PROMPTS.md`'ye yazar.
- **Bütün görseller tek plandan.** `art/plan.json` setleri, karakterleri (her pozun adı ve tarifiyle) ve nesneleri
  yazar; `art.py` bunları tutarlılığı koruyan sırayla ister (stil denemesi, set, katmanlar, poz sayfaları, nesneler).
  Gemini uygulamasında her cevabı `art.py take` yerine koyar, keser, plandaki adlarla adlandırır; gerçek saydamlığı
  olmayan ya da poz sayısı tutmayan sayfayı kesmeden geri yollar. API anahtarı varsa `art.py make` hepsini kendisi
  ister, her görseli uyması gereken görsellerle birlikte gönderir. Görseller gelmeden `art.py stand-ins` plandaki
  her katman, poz ve nesne için etiketli yer tutucu kesikler koyar: film, sesi ve animatiği ilk gün yazılır, gerçek
  görseller geldikçe yerlerine oturur.
- **Tek film, her kadraj.** 16:9 kurulan film 9:16 da çıkar: her plana bir `keep()` satırı, kamera dikeyde oyuncuyu
  kadrajda tutsun diye gerektiği kadar kayar, sığmazsa geri çekilir, setin kenarını asla göstermez; yatay film
  bayt bayt aynı kalır. Yazılar `orient()` ve `pin()` ile kadraja göre yer alır. Simit'in dikey hâli böyle yapıldı.
- **Gerçek çalgılar, açık lisansla.** `sounds.py` CC0 Versilian kütüphanesinden 44 çalgı getirir, Türkçe adlarıyla da
  bulunur (`kanun`, `def`, `bendir`, `zil`, `saz`, `dümbelek`, `ney`); `list --style karagoz` stilin istediği
  çalgıları önce sayar. Yalnız gereken kayıtlar iner (perdeli çalgıda menzile yayılmış bir düzine nota, davulda üç
  şiddetin her birinden iki üç vuruş), lisans satırı ve commit'iyle; `S.instrument()` notayı en yakın kayıttan
  çalar, vuruşları sırayla döndürür ki bir trampete aynı kayıt üst üste çalmasın.
- **Animatik ve kayıtlı format.** `make.py animatic` filmin her vuruşundan bir pozu, plan adı, boyu ve hareketiyle,
  filmin kendi sesi üstünde tutar: bütün zamanlama saniyeler içinde (Simit: 46 poz, ekran kartı olmadan 35 saniye).
  Beğenilen film `formats.py save` ile format olur (görünüş, yazı tipi ve lisansı, kayıtlı çalgılar, kadraj,
  her planın boyu, hareketi ve süresi, açılış ve kapanış türü); sonraki film `init_project.py --like` ile o dilde
  başlar, hikâyesi, görselleri ve müziği yeni olur.
- **Film kendini denetler.** Sayfa kendi kurallarını söyler (kesmede plan boyu ve hareket tekrarı, aynı geçiş iki kez,
  ekrandaki yazıda tire ve yapay kalıplar); taslak ve final videonun kendisinde denetlenir: ilk iki saniye
  kıpırdamıyorsa FAIL, hiçbir şeyin oynamadığı plan, tek karelik parlama, diğerlerinden çok farklı sesli plan adıyla
  söylenir.
- **API anahtarı şart değil.** Görseller Gemini uygulamasından gelebilir; mekânlar, poz sayfaları ve nesne
  sayfaları için işe yarayan istemler `references/nano-banana-3.md` içinde.

## Dene

Gerekenler: Node 22+, Python 3.9+, ffmpeg, Google Chrome. API anahtarı gerekmez.

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
python3 scripts/init_project.py ~/simit --example simit      # örnek film
python3 scripts/make.py stills ~/simit                       # karelerden tek bir temas sayfası
python3 scripts/make.py animatic ~/simit                     # her vuruşa bir poz, plan adlarıyla, filmin sesiyle (saniyeler)
python3 scripts/make.py draft ~/simit                        # ~/simit/renders/draft-v1.mp4, yarım boy, sesli
python3 scripts/make.py final ~/simit                        # ~/simit/simit.mp4
```

Sonra `~/simit/film.js` içinde bir sayıyı değiştir (bir işaret, bir kamera hareketi, bir ses) ve yeniden çıkar.
`python3 scripts/make.py serve ~/simit` tarayıcıda canlı önizleme açar. Kendi filmin
`init_project.py filmim --film [--format 9:16]` ile başlar.

## Ajan skill'i olarak

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Ajana filmin ne anlattığını söyle ("20 saniyelik kesme kağıt bir film: kedi pazarda balık çalıyor"). İş akışı
`SKILL.md` içinde: brif, sahne akışı, görseller, parçalar, kareler, ses, taslak, final. Ajan devam etmeden önce
sahne akışını, görselleri, kareleri ve taslağı sana gösterir.

## Görsel modu

Araç setinin ilk modu, tek bir görselin katmanları üzerinde kamerayı gezdirir; derinlik haritasıyla kabartma verir
(`examples/valley`, `references/scene-format.md`). Canlı bir arka plan ya da kısa bir döngü verir, film değil:

```bash
python3 scripts/init_project.py ~/vadi --example valley && python3 scripts/make.py draft ~/vadi
```

## Yapı

```
SKILL.md             ajanın iş akışı; AGENTS.md, GEMINI.md ona yönlendirir
engine/film.js       film motoru (three.js): tabaka setleri, parçalar, pozlar, kamera, kesmeler, yazı, görünüm
engine/sound.js      filmin sesi: ton, gürültü, telli ses, kayıt, yankı, sınırlayıcı (OfflineAudioContext)
engine/filmcore.js   tarayıcı gerektirmeyen film matematiği (kamera düzeni, zaman çizelgesi, kontroller), testli
scripts/pieces.py    katmanlardan (trim) ve poz ya da nesne sayfalarından (split) parça kesme
scripts/voice.py     seslendirme: Gemini TTS ya da ElevenLabs, ses seçme, ses işleme, altyazı, SRT
scripts/art.py       filmin bütün görselleri tek plandan: istemler sırayla, indirileni yerleştirip kesme, API ile otomatik
scripts/styles.py    stil kütüphanesi: list, show, board, prompts, apply, check (styles/*.json)
scripts/sounds.py    CC0 kayıtlı çalgılar (VCSL): list, get; Türkçe adlarla arama, stilin istediği çalgılar
scripts/fonts.py     Google Fonts koleksiyonundan lisansıyla tam yazı tipi (Türkçe harf denetimi)
scripts/nb3.py       API ile Nano Banana 3: generate, decompose, svg, isolate, plate, depth (önbellekli)
scripts/capture.mjs  headless Chrome ile deterministik kare ve ses yakalama, sonra ffmpeg
scripts/make.py      stills / animatic / draft / final / serve
scripts/formats.py   kayıtlı formatlar: biten filmin dili (görünüş, yazı, çalgılar, kadraj, ritim); init_project.py --like
scripts/audio.py     filmler için -14 LUFS mastering; görsel modu için miks ve mastering
scripts/qc.py        bitmiş dosyada kontroller
templates/film.js    yeni bir projenin başlangıç filmi
examples/            simit (film), sinek (film, Karagöz), valley (görsel modu), demo (görsel modu, çizilmiş katmanlar)
references/          film zanaatı, film biçimi, ses, Nano Banana 3 notları; görsel modu biçimi ve hareket
tests/               python3 -m unittest discover -s tests; node --test tests/*.test.mjs
```

## Yapay zekâ görselleri hakkında

Nano Banana çıktıları görünmez SynthID filigranı ve indirildikleri haliyle C2PA içerik kimliği taşır. Kesilen
parçalar da çıkan video da yeni dosyalardır: üretilmiş görsellerden yapılmış bir filmi platformun istediği yerde
yapay zekâ ile üretilmiş diye etiketle. Her örneğin görsellerinin kaynağı kendi README'sinde yazılı.

## Teşekkür

Zanaat kuralları (ilk kareden başlayan kanca, her vuruşta bir oyuncu, plan boyunu değiştiren kesmeler, ilk
taslaktan itibaren ses, -14 LUFS), deterministik render sözleşmesi (`window.READY` / `window.captureFrame`) ve
"önce göster, sonra sor" ilkesi Sarp Yıldız'ın [cinecode](https://github.com/sarpstar/cinecode) projesinden (MIT)
gelir. Kod bu proje için yazılmıştır. three.js MIT lisanslıdır (`engine/vendor/THREE-LICENSE`). Yazı tipleri:
`examples/simit` içinde Fraunces, `examples/sinek` içinde Rozha One, `examples/valley` içinde Inter; hepsi SIL Open Font License 1.1 ile dağıtılır
(kendi `fonts/OFL.txt` dosyalarında).

## Lisans

MIT
