<p align="center">
  <img src="docs/media/lockup.png" alt="cinezhann" width="560">
</p>

<p align="center">
  <b>Nano Banana 3 görsellerinden, kodla yapılan kesme kağıt filmler.</b><br>
  Model mekânı çizip katmanlara ayırır, karakterlerin poz sayfalarını ve nesneleri çizer. Bir yapay zekâ kodlama ajanı
  parçaları kesip three.js'te plan plan oynatır, sesi aynı dosyada yazar ve sana bitmiş bir MP4 verir.
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><b>▶ Canlı 3B Sahne Demosu</b></a> ·
  <a href="README.en.md">English</a> ·
  <a href="#örnek-filmler">Örnek filmler</a> ·
  <a href="#kurulum">Kurulum</a> ·
  <a href="#hızlı-başlangıç">Hızlı başlangıç</a> ·
  <a href="#sss">SSS</a>
</p>

<p align="center">
  <a href="https://github.com/oguzhan-yildirim/cinezhann/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/oguzhan-yildirim/cinezhann/tests.yml?branch=main&label=tests&style=flat-square" alt="tests"></a>
  <a href="https://github.com/oguzhan-yildirim/cinezhann/releases"><img src="https://img.shields.io/github/v/release/oguzhan-yildirim/cinezhann?style=flat-square&color=C37232" alt="release"></a>
  <img src="https://img.shields.io/badge/license-MIT-C37232?style=flat-square" alt="license: MIT">
  <img src="https://img.shields.io/badge/g%C3%B6rseller-Nano%20Banana%203-1a1a1a?style=flat-square" alt="görseller: Nano Banana 3">
  <img src="https://img.shields.io/badge/ajanlar-Claude%20Code%20%C2%B7%20Gemini%20CLI%20%C2%B7%20Cursor%20%C2%B7%20Codex-1a1a1a?style=flat-square" alt="ajanlar: Claude Code, Gemini CLI, Cursor, Codex">
  <img src="https://img.shields.io/badge/render-three.js%20%C2%B7%20ffmpeg-1a1a1a?style=flat-square" alt="render: three.js, ffmpeg">
  <a href="https://github.com/sponsors/oguzhan-yildirim"><img src="https://img.shields.io/badge/sponsor-GitHub%20Sponsors-ea4aaa?style=flat-square&logo=githubsponsors&logoColor=white" alt="Sponsor"></a>
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><img src="https://img.shields.io/badge/%E2%96%B6%20Taray%C4%B1c%C4%B1da%20Canl%C4%B1%203B%20Sahne%20Demosu-Kurulumsuz%20%C2%B7%20WebGL2%20Katmanlar%C4%B1-C37232?style=for-the-badge" alt="Tarayıcıda Canlı 3B Sahne Demosu"></a>
</p>

<p align="center">
  <a href="https://oguzhan-yildirim.github.io/cinezhann/"><img src="docs/media/reel.webp" alt="cinezhann ile yapılmış sekiz filmden sahneler ve 3B katman görünümü: Simit, Gece (Neon Night), Gölge (Noir Comic), Sinek, Dondurma, Lale, Turna ve Kirpi" width="100%"></a>
</p>
<p align="center"><sub>cinezhann ile yapılmış sekiz filmden sahneler ve 3B katman görünümü. Her görsel Nano Banana 3'ten, her kare başsız Chrome'da koddan.</sub></p>

Kendi bilgisayarında çalışır: en iyi **Claude Code**'da (masaüstü uygulaması, VS Code eklentisi, terminal), ayrıca
Gemini CLI, Cursor ve Codex gibi ajanlarda ya da elle. API anahtarı şart değil: görselleri Gemini uygulamasında
Nano Banana 3'e çizdirirsin, kit istemleri sırasıyla verir, gelen her cevabı keser ve yerine koyar.

## Örnek filmler

Sekizi de `examples/` içinde, görselleri ve sesiyle, render'a hazır: `init_project.py filmim --example gece`.

<table>
  <tr>
    <td width="25%"><a href="examples/simit"><img src="docs/media/stills/simit.jpg" alt="Simit: vapurda çay bardağının yanında simidi kapan martı"></a><br><sub><b>Simit</b> · kesme kağıt · 21 sn<br>Sabah vapurunda bir martı yolcunun simidini kapar.</sub></td>
    <td width="25%"><a href="examples/sinek"><img src="docs/media/stills/sinek.jpg" alt="Sinek: Karagöz perdesinde komşu, uyuyan kayıkçının burnundaki sineğe at kılı süpürgesiyle vuruyor"></a><br><sub><b>Sinek</b> · Karagöz · 20 sn<br>Komşu sineği kovalarken kayıkçıya vurur, kafayı yer.</sub></td>
    <td width="25%"><a href="examples/kirpi"><img src="docs/media/stills/kirpi.jpg" alt="Kirpi: suluboya ormanda göletin kıyısında elmaya bakan kirpi"></a><br><sub><b>Kirpi</b> · suluboya masal kitabı · 16 sn<br>Rüzgâr elmayı gölete atar, kirpi top olup peşinden yuvarlanır.</sub></td>
    <td width="25%"><a href="examples/turna"><img src="docs/media/stills/turna.jpg" alt="Turna: masadaki kâğıt turna açık pencereden şehre bakıyor"></a><br><sub><b>Turna</b> · origami · 17 sn<br>Uçamayan kâğıt turna kendini uçağa katlar, pencereden çıkar.</sub></td>
  </tr>
  <tr>
    <td width="25%"><a href="examples/dondurma"><img src="docs/media/stills/dondurma.jpg" alt="Dondurma: risograf baskı bir sokakta dondurmacı külahı uzun çubuğun ucunda kızın önünde oynatıyor"></a><br><sub><b>Dondurma</b> · risograf · 16 sn<br>Maraş dondurmacısı kızla oynar; kız parayı fesine fırlatır.</sub></td>
    <td width="25%"><a href="examples/lale"><img src="docs/media/stills/lale.jpg" alt="Lale: minyatür bir saray bahçesinde laleyi yiyen keçi ve elleri kavuşmuş bahçıvan"></a><br><sub><b>Lale</b> · minyatür · 17 sn<br>Bahçıvanın tek lalesini keçi yer; bir gözyaşı yeni bir tomurcuk açar.</sub></td>
    <td width="25%"><a href="examples/gece"><img src="docs/media/stills/gece.jpg" alt="Gece: yağmurlu sokakta şemsiyeli kurye, tepesinde GECE yazan neon tabela yanıyor"></a><br><sub><b>Gece</b> · neon night · 7 sn<br>Kurye geçerken elektrik gider; tabela harf harf yeniden yanar.</sub></td>
    <td width="25%"><a href="examples/golge"><img src="docs/media/stills/golge.jpg" alt="Gölge: tek bir lambanın aydınlattığı arka sokakta dedektif, arkasındaki duvarda üstüne gelen dev bir gölge"></a><br><sub><b>Gölge</b> · noir çizgi roman · 8 sn<br>Duvardaki gölge adım adım büyür; şimşek çakar, sokakta kimse yoktur.</sub></td>
  </tr>
</table>

Sesiyle izlemek için örneği kendi bilgisayarında çıkar: `make.py final` birkaç dakikada 1080p MP4 verir. Her örneğin
README'si planlarını saniye saniye ve her görselin, yazı tipinin, sesin nereden geldiğini yazar.

## Nasıl çalışır

```
brif ─► sahne akışı ─► Nano Banana 3: katmanlara ayrılmış mekânlar, poz sayfaları, nesne sayfaları
     ─► pieces.py (nerede durduğunu bilen parçalar) ─► film.js (mekânlar, planlar, act(), sound())
     ─► make.py stills ─► make.py animatic ─► make.py draft ─► make.py final [--format 9:16]
```

1. **Görseller tek plandan.** `art/plan.json` mekânları, karakterleri (her pozun adı ve tarifiyle) ve nesneleri
   yazar. `art.py` istemleri tutarlılığı koruyan sırayla verir: stil denemesi, mekân, katmanlar, poz sayfaları,
   nesneler. Gemini'den gelen her cevabı `art.py take` yerine koyar, keser, plandaki adlarla adlandırır.
2. **Parçalar yerini bilir.** Mekânın her katmanı görseldeki yerinde, kendi tabakasında durur. Poz sayfasından kesilen
   her poz ayağını ya da ortasını bilir, poz değişince karakter kaymaz.
3. **Film bir dosya.** `film.js` her parçayı ve kamerayı zamanın saf fonksiyonu olarak kurar: hazırlık, yay, ikişer
   karede pozlar, yollar, kamera hareketi. Ses aynı işaret sabitlerine yazılır. Her kare tek başına çizilir, aynı
   film her seferinde aynı videoyu verir.
4. **Kendini denetler.** Kesmede plan boyu ya da kamera hareketi tekrarlanırsa, ilk iki saniye kıpırdamazsa, bir
   planda hiçbir şey oynamazsa, tek karelik bir parlama olursa ya da bir plan ötekilerden çok farklı sesliyse
   adıyla söyler. Ses -14 LUFS / -1 dBTP'ye ayarlanır.

## Neler var

- **Katmanlardan mekân.** Bir mekân, uzaktan yakına katmanlara ayrılmış tek bir görsel. Kamera hareket edince
  tabakalar birbirinin önünden kayar; plaka kenarda aynalanır, kamera setin kenarını göstermez.
- **Poz sayfalarından karakter.** "Aynı martı, üç ayakta duruş pozu" ve "önceki sayfadaki martının aynısı, uçarken,
  beş poz" istekleri, boyu ve ayağı kaymayan bir oyuncu kadrosu verir. Pivotlar, bağlı parçalar (kolda el, bardakta
  buhar), bükülme ve dalga ağları, ezilip uzama.
- **Gerçek bir kamera.** Dolly, zoom, yörünge, yükselme, pan, odak ve alan derinliği, el kamerası, planlar arasında
  savrulma ve geçiş, istenirse hareket bulanıklığı. `make.py sheets` kamerayı geri çekip görselin tabaka tabaka nasıl
  kurulduğunu gösteren ayrı bir video çıkarır.
- **Harf harf yazı.** Başlıklar harf harf ya da kelime kelime, filmin kendi yazı tipiyle, camın üstünde
  (`screen: true`) ya da dünyanın içinde; harfler neon tüp gibi tek bir çizgi ya da çizgi romandaki gibi konturlu olabilir.
- **Ses filmin içinde yazılır.** `sound(S)` tonları, tohumlu gürültüyü, telli çalgı seslerini ve kayıtları resimle
  aynı işaretlere, ortak bir yankıya yerleştirir. Örneklerde davul makinesi, kanun, ney, kudüm, marimba, gitar:
  hepsi kodla.
- **Seslendirme ve altyazı.** `voice.py` metni Gemini TTS ya da ElevenLabs ile seslendirir, sesleri dinletir, sese
  filmin işlemesini verir (yakın, radyo, telefon, bant), müziği her cümlede kısar, kelime kelime altyazı basar ve
  SRT yazar.
- **36 stil, Nano Banana 3 için yazılmış.** Her stil: modelin o malzemeyi nasıl çizeceği, rolleriyle palet, Türkçe
  harfleri denetlenmiş açık lisanslı yazı tipi, motorun görünümü (gren, vinyet, kâğıt, gölge, ikişerli kare), kamera
  ve hareket dili, ses paleti (tempo, usul, makam ya da dizi, çalgılar). Dokuzu Türk geleneğinden: Karagöz, minyatür,
  ebru, çini, kilim, Yeşilçam afişi, eski kartpostal, kahvehane resmi, tezhip.
- **Görseller gelmeden film.** Mekânı ve karakteriyle açılan film ilk sahnesini sesiyle birlikte hemen oynar: plandaki
  her katmanın, pozun ve nesnenin yerinde etiketli bir yer tutucu durur, gerçek görseller geldikçe aynı adlarla yerine
  oturur.
- **Tek film, her kadraj.** 16:9 kurulan film 9:16 da çıkar: her plana bir `keep()` satırı, kamera dikeyde oyuncuyu
  tutacak kadar kayar. Yazılar `orient()` ve `pin()` ile kadraja göre yer alır.
- **Gerçek çalgılar, açık lisansla.** `sounds.py` CC0 Versilian kütüphanesinden 44 çalgı getirir, Türkçe adlarıyla da
  (`kanun`, `def`, `bendir`, `zil`, `saz`, `dümbelek`, `ney`).
- **Animatik ve kayıtlı format.** `make.py animatic` her vuruştan bir pozu filmin sesi üstünde tutar: bütün
  zamanlama saniyeler içinde. Beğenilen film `formats.py save` ile format olur; sonraki film `init_project.py --like`
  ile o dilde başlar.
- **Canlı önizleme.** `make.py serve` filmi tarayıcıda sesiyle oynatır: boşlukla oynat, oklarla kare kare ya da plan plan
  gez, `L` ile tek planı döngüye al. Dosyayı kaydedince film kaldığın yerden yeni hâliyle açılır.
- **Hatanın yerini söyler.** Bozuk bir satır render'ı `film.js:28` diye yeriyle durdurur; yanlış yazılan bir alanın ya da
  seçeneğin doğrusunu önerir, eksik görselleri parçalarının adıyla sayar.

## Gereksinimler

- Node 22+, Python 3.9+, ffmpeg, Google Chrome (ya da Chromium).
- Görseller için: Gemini uygulamasında Nano Banana 3 ya da isteğe bağlı bir Gemini API anahtarı (`art.py make`
  hepsini kendisi ister).
- Ekran kartı şart değil: Chrome yazılımla çizer. Ekran kartsız, dört çekirdekli bir makinede yarım boy taslak saniyede
  4 ila 15 kare, 1080p final saniyede 1 ila 5 kare çıkar: 16 saniyelik bir final, sahnenin ağırlığına göre 2 ila 10
  dakika sürer.
- Hepsi yerinde mi: `python3 scripts/make.py doctor` tek tek bakar, eksik olanın nereden geleceğini yazar.

## Kurulum

### Claude Code (önerilen)

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann ~/.claude/skills/cinezhann
pip install -r ~/.claude/skills/cinezhann/requirements.txt
```

Claude Code'a filmin ne anlattığını söyle: "20 saniyelik kesme kağıt bir film: kedi pazarda balık çalıyor".
İş akışı `SKILL.md` içinde: brif, sahne akışı, görseller, parçalar, kareler, ses, taslak, final. Ajan devam
etmeden önce sahne akışını, görselleri, kareleri ve taslağı sana gösterir.

### Gemini CLI, Cursor, Codex

Repoyu klonla ve ajanı repo klasöründe aç. `AGENTS.md` ve `GEMINI.md` ajanı `SKILL.md`'ye yönlendirir.

### Elle

```bash
git clone https://github.com/oguzhan-yildirim/cinezhann && cd cinezhann
pip install -r requirements.txt
```

## Hızlı başlangıç

```bash
python3 scripts/init_project.py ~/dondurma --example dondurma   # örnek film: görselleri, yazı tipi, sesi
python3 scripts/make.py stills ~/dondurma                       # karelerden tek bir temas sayfası
python3 scripts/make.py animatic ~/dondurma                     # her vuruşa bir poz, plan adlarıyla, filmin sesiyle
python3 scripts/make.py draft ~/dondurma                        # renders/draft-v1.mp4, yarım boy, sesli, denetimli
python3 scripts/make.py final ~/dondurma                        # dondurma.mp4, 1080p
python3 scripts/make.py final ~/dondurma --format 9:16          # aynı film, dikey
python3 scripts/make.py sheets ~/dondurma                       # görsel nasıl kuruldu: tabakalar üç boyutlu
```

Sonra `python3 scripts/make.py serve ~/dondurma` ile canlı önizlemeyi aç, `~/dondurma/film.js` içinde bir sayıyı değiştir
(bir işaret, bir kamera hareketi, bir nota) ve kaydet: film yeni hâliyle oynar. Taslakta yalnız üstünde çalıştığın
planlar için `--shots toss,fez` yeter. Kendi filmin şöyle başlar:

```bash
python3 scripts/init_project.py ~/filmim --film --style minyatur --place "bir saray bahçesi" --character "yaşlı bir bahçıvan"
python3 scripts/make.py serve ~/filmim                             # film şimdiden oynar: ilk sahnesi, etiketli yer tutucularla
python3 scripts/art.py status ~/filmim                             # sırada hangi görsel var; istemler art/PROMPTS.md içinde
python3 scripts/art.py take ~/filmim test ~/Downloads/deneme.png   # Gemini'den gelen her cevap, kendi adımının adıyla
```

<img src="docs/media/first-scene.webp" alt="Aynı ilk sahne iki kez: üstte etiketli yer tutucularla, altta çizilmiş bahçıvan, bahçe ve el ile; yürür, el onu dürter, irkilir, başlık düşer">

Üstte yeni açılmış bir film, altta aynı film görselleri gelince (buradakiler Lale ve Simit örneklerinden). Önizleme açık
kalsın: `take` ile verilen her görsel, yer tutucusunun yerinde kendiliğinden belirir. Zeminin yeri ve elin değdiği nokta
`film.js` içinde gözle ayarlanır. Mekânlar, karakterler, pozlar ve nesneler `art/plan.json` içinde yazar. Planı
değiştirince `art.py prompts` istemleri, `art.py stand-ins` yer tutucuları yeniler.

## SSS

**API anahtarı gerekiyor mu?** Hayır. Görselleri Gemini uygulamasında Nano Banana 3 çizer, gerisi senin
bilgisayarında çalışır. API anahtarın varsa `art.py make` görselleri kendisi ister.

**Görseller her seferinde farklı mı gelir, karakter tutarlı kalır mı?** Aynı sohbette, stil denemesi ve ilk poz
sayfası referans verilerek istenir ("önceki sayfadaki martının aynısı"). `references/nano-banana-3.md` işe yarayan
istemleri yazar; `art.py take` saydamlığı olmayan ya da poz sayısı tutmayan sayfayı kesmeden geri yollar.

**Kendi çizimlerimi kullanabilir miyim?** Evet. Katmanlı bir PNG ya da saydam arka planlı bir poz sayfası olması
yeter; `pieces.py trim` ve `pieces.py split` keser.

**Dikey video?** `make.py final --format 9:16`. Film yeniden yazılmaz: her plandaki `keep()` satırı kamerayı dikey
kadrajda oyuncuya göre kaydırır.

**Kiti güncelleyince eski filmlerim bozulur mu?** Hayır. Her proje kendi motor kopyasıyla çalışır ve o kopyayla aynı
kareleri vermeyi sürdürür. Yeni motora geçirmek istersen `init_project.py ~/filmim --update-engine`.

**Müzik ve efektler nereden?** Örneklerde hepsi `film.js` içinde kodla yazılmış (ton, gürültü, telli ses).
İstersen `sounds.py` CC0 kayıtlı çalgılar getirir, `S.sample` kendi kaydını çalar.

**Yapay zekâ görselleri hakkında?** Nano Banana çıktıları görünmez SynthID filigranı ve indirildikleri hâliyle C2PA
içerik kimliği taşır. Üretilmiş görsellerden yapılmış bir filmi platformun istediği yerde yapay zekâ ile üretilmiş
diye etiketle. Her örneğin görsellerinin kaynağı kendi README'sinde yazılı.

**Neden kesme kağıt?** Nano Banana 3 bir mekânı katmanlarına ayırabiliyor ve aynı karakteri sayfalar boyunca aynı
çiziyor. Bu ikisi kesme kağıt animasyonun tam ihtiyacı: hareket eden düz tabakalar ve değişen pozlar. Kod da her
karenin aynı çıkmasını, her şeyin sayıyla düzeltilebilmesini sağlar.

## Yapı

```
SKILL.md             ajanın iş akışı; AGENTS.md, GEMINI.md ona yönlendirir
engine/film.js       film motoru (three.js): tabaka setleri, parçalar, pozlar, kamera, kesmeler, yazı, görünüm
engine/sound.js      filmin sesi: ton, gürültü, telli ses, kayıt, yankı, sınırlayıcı (OfflineAudioContext)
engine/filmcore.js   tarayıcı gerektirmeyen film matematiği (kamera düzeni, zaman çizelgesi, kontroller), testli
engine/motion.js     hareket matematiği: yumuşatma, yay, hazırlık, ikişer kare, yollar, tohumlu gürültü
engine/preview.js    canlı önizleme: ses, tuşlar, tek plan döngüsü, kaydedince yeniden açılma
engine/grab.js       bitmiş kareyi render'a verir; grafik işlemi çökünce siyah kalan kare yeniden çizilir
engine/cinezhann.js  görsel modu: tek bir görselin katmanları üzerinde kamera
scripts/init_project.py  yeni proje: film, stil, kayıtlı format ya da örnek; --update-engine
scripts/art.py       filmin bütün görselleri tek plandan: istemler sırayla, cevabı yerleştirip kesme, API ile otomatik
scripts/pieces.py    katmanlardan (trim) ve poz ya da nesne sayfalarından (split) parça kesme
scripts/make.py      stills / animatic / draft / final / sheets / serve / doctor
scripts/capture.mjs  headless Chrome ile deterministik kare ve ses yakalama, sonra ffmpeg
scripts/qc.py        bitmiş dosyada kontroller
scripts/styles.py    stil kütüphanesi (styles/*.json): list, show, board, prompts, apply, check
scripts/voice.py     seslendirme: Gemini TTS ya da ElevenLabs, ses işleme, altyazı, SRT
scripts/sounds.py    CC0 kayıtlı çalgılar (VCSL), Türkçe adlarla
scripts/fonts.py     Google Fonts koleksiyonundan lisansıyla yazı tipi (Türkçe harf denetimi)
scripts/nb3.py       API ile Nano Banana 3: generate, decompose, isolate, plate, depth (önbellekli)
scripts/formats.py   kayıtlı formatlar; init_project.py --like
scripts/audio.py     -14 LUFS mastering
scripts/layers.py    görsel modu: katmanları içe alma, ölçme, SVG'den ayırma, sahneye koyma
templates/film.js    yeni bir projenin başlangıç filmi
examples/            simit, sinek, kirpi, turna, dondurma, lale, gece, golge (filmler); valley, demo (görsel modu)
references/          film zanaatı, film biçimi, ses, Nano Banana 3 notları
tests/               python3 -m unittest discover -s tests; node --test tests/*.test.mjs
```

Araç setinin ilk modu da duruyor: tek bir görselin katmanları üzerinde kamerayı gezdiren görsel modu
(`examples/valley`, `references/scene-format.md`). Canlı bir arka plan ya da kısa bir döngü verir.

## Testler

```bash
node --test tests/engine.test.mjs tests/film.test.mjs
python3 -W error -m unittest discover -s tests
```

Python testleri örnek filmleri gerçekten açar: her görselin ve yazı tipinin yüklendiğini, kare sayısını ve
görsellerin yer tutucu olmadığını denetler. Her push'ta GitHub Actions'ta çalışır.

## Emeği geçenler

Zanaat kuralları (ilk kareden başlayan kanca, her vuruşta bir oyuncu, plan boyunu değiştiren kesmeler, ilk
taslaktan itibaren ses, -14 LUFS), deterministik render sözleşmesi (`window.READY` / `window.captureFrame`) ve
"önce göster, sonra sor" ilkesi Sarp Yıldız'ın [cinecode](https://github.com/sarpstar/cinecode) projesinden (MIT)
gelir. Kod bu proje için yazılmıştır. three.js MIT lisanslıdır (`engine/vendor/THREE-LICENSE`). Yazı tipleri SIL Open
Font License 1.1 ile dağıtılır, her biri kendi `fonts/OFL.txt` dosyasıyla: Fraunces (simit), Rozha One (sinek),
Lora (kirpi), Quicksand (turna), Space Grotesk (dondurma), Cormorant SC (lale), Righteous (gece), Bangers (golge), Inter
(valley). Örneklerin görselleri Nano Banana 3 ile üretildi, karakterleri bu filmler için yaratıldı.

## Lisans

MIT
