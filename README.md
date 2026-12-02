# 🐣 Yumurcak Kreş

> **Kreş yönetimi, öğretmen takibi ve veli iletişimini tek platformda birleştiren mobil SaaS uygulaması.**

Yumurcak; kreşlerin günlük operasyonlarını, öğretmenlerin çocuk takibini ve velilerin çocuklarıyla ilgili günlük bilgilere erişimini tek bir mobil uygulamada birleştirmek amacıyla geliştirilmiştir.

Uygulama **Expo / React Native + Firebase** altyapısı üzerine kuruludur ve yönetici, öğretmen, veli ve superadmin rollerini destekler.

---

## 🚀 Güncel Durum

### 🟢 Ürün durumu: Gerçek kurumlarda kullanıma geçiş

Yumurcak'ın temel ürün modülleri ve yönetim akışları geliştirilmiştir. Proje artık pilot/test kurumu arama aşamasında değil; **gerçek kurumların kurulumu, kullanıma alınması, kullanıcı alışkanlığının oluşturulması ve ticari devamlılığın sağlanması** aşamasındadır.

```txt
Mobil uygulama ve temel modüller     ✅ Geliştirildi
Yönetici / öğretmen / veli rolleri   ✅
Web yönetim paneli                   ✅ Temel fazlar tamamlandı
Android uygulaması                  ✅ Google Play'de yayında
Gerçek kurumlarla başlangıç          🟢 DEVAM EDİYOR
1. kurum deneyimi                    ⚠️ Kullanım durdu
2. kurum kurulumu                    🟡 Tamamlanma aşamasında
Kurum içi eğitim ve alışkanlık       🔄 Devam eden odak
Geri bildirim ve iyileştirmeler      🔄 Sürekli
Yeni kurum kazanımı                  🎯 Büyüme odağı
Apple / iOS süreçleri               🟡 Ayrı takip ediliyor
```

İlk gerçek kurum uygulamayı denedi; ancak velilerin uygulamayı benimsemesi ve aktif kullanması tarafında yaşanan güçlükler nedeniyle kurum kullanımı bıraktı. Bu deneyim, ürünün yalnızca teknik olarak çalışmasının yeterli olmadığını; veli ve öğretmen adaptasyonu, kurum içi iletişim ve kurulum sonrası desteğin de kritik olduğunu gösterdi. İkinci kurumun kurulumu ise tamamlanma aşamasındadır.

Bu nedenle mevcut aşama **pilot kurum arayışı değil, gerçek müşteri onboarding'i ve kullanımın sürdürülebilir hâle getirilmesidir.**

---

# 🎯 Ürünün Amacı

Yumurcak'ın amacı kreş içerisindeki dağınık iletişim ve takip süreçlerini tek bir dijital sistem altında toplamaktır.

Geleneksel yapı:

```txt
Öğretmen
   ↓
Kağıt / WhatsApp / Excel
   ↓
Yönetici
   ↓
Veli
```

Yumurcak ile:

```txt
             ┌──────────────┐
             │   YUMURCAK   │
             └──────┬───────┘
                    │
       ┌────────────┼────────────┐
       ↓            ↓            ↓
    Yönetici     Öğretmen       Veli
       │            │            │
       └────────────┼────────────┘
                    ↓
             Firebase Backend
```

Tüm taraflar aynı veri yapısı üzerinden çalışır.

---

# 👥 Kullanıcı Rolleri

## 👨‍💼 Yönetici

Kreşin tüm operasyonunu yönetir.

* Kurum yönetimi
* Sınıf yönetimi
* Öğretmen yönetimi
* Çocuk yönetimi
* Veli bağlantıları
* Ödeme takibi
* Yemek listeleri
* Ders programları
* Galeri
* Duyurular
* Anketler
* Kurum Zili
* Medikal bilgiler
* Gelişim takibi
* Uyum takibi
* Rozetler
* Belgeler / PDF
* Tema yönetimi
* Abonelik

---

## 👩‍🏫 Öğretmen

Günlük çocuk takibinin merkezidir.

* Günlük rapor
* Ruh hali
* Kahvaltı / öğle / ara öğün
* Uyku
* Tuvalet
* Öğretmen notu
* Yoklama
* Fiziksel gelişim
* Uyum takibi
* Haftanın Yıldızı
* Rozet
* Galeri
* Ders programı
* Duyuru
* Mesajlaşma
* Hazır duyuru araçları
* Günlük kontrol paneli

---

## 👨‍👩‍👧 Veli

Çocuğuyla ilgili bilgileri tek uygulamadan takip eder.

* Günlük özet
* Günlük rapor
* Yemek bilgileri
* Uyku
* Tuvalet
* Ruh hali
* Öğretmen notları
* Yoklama
* Fiziksel gelişim
* Aylık gelişim
* Sınıf ortalaması
* Uyum skoru
* Rozetler
* Haftanın Yıldızı
* Galeri
* Fotoğraf / video
* Duyurular
* Anketler
* Mesajlaşma
* Ödeme bilgileri
* Yemek listesi
* Ders programı
* PDF belgeleri
* Bildirim merkezi

---

## 🛡️ Superadmin

Yumurcak platformunun merkezi yönetimi için kullanılan yönetim katmanıdır.

* Kreş yönetimi
* Kurum kontrolü
* Kullanıcı yönetimi
* Sistem yönetimi
* Merkezi içerik yapıları
* Abonelik kontrolü

---

# 📱 Ana Modüller

## 📋 Günlük Takip

Öğretmen tek ekrandan çocuğun günlük durumunu kaydedebilir.

### Günlük rapor

* Ruh hali
* Kahvaltı
* Öğle yemeği
* Ara öğün
* Uyku süresi
* Tuvalet
* Öğretmen notu

Yemek durumları:

```txt
Yemedi
Az yedi
Bitirdi
```

girilebilir.

---

# 🧒 Gelişim Takibi

Çocuğun fiziksel gelişimi düzenli olarak kaydedilebilir.

Veli tarafında:

* Aylık Gelişim
* Sınıf Ortalaması

ekranları bulunur.

Sınıf ortalaması:

* Minimum 5 çocuk şartı
* Anonim karşılaştırma
* Çocuk isimlerini göstermeme
* Sıralama / derece göstermeme

mantığıyla çalışır.

---

# 🌱 Uyum Modülü

Yeni başlayan çocukların ilk 30 günlük adaptasyon sürecini takip etmek için geliştirilmiştir.

```txt
Yeni başlayan çocuk
        ↓
30 günlük takip
        ↓
Öğretmen günlük değerlendirmesi
        ↓
Uyum skoru
        ↓
Veli bilgilendirmesi
```

Özellikler:

* Yeni başlayan öğrenci tanımlama
* Günlük uyum kaydı
* Öğretmen Uyum Takibi
* Otomatik uyum skoru
* 30 günlük takip
* Takibin otomatik kapanması
* Veli Uyum Skoru
* Uyum bildirimleri

---

# 🏆 Rozet & Haftanın Yıldızı

Çocukların olumlu davranışlarını desteklemek için geliştirilmiştir.

* Haftanın Yıldızı
* Rozet verme
* Rozet geçmişi
* Veli Rozetlerim
* Haftalık rozet kartı
* Push bildirimi

Rozetler yalnızca ilgili çocuğun velisi tarafından görüntülenebilir.

---

# 📸 Galeri

Kreş ile veli arasındaki görsel iletişimi sağlar.

Desteklenen içerikler:

* Fotoğraf
* Video
* Çoklu medya
* Grid görünümü
* Uygulama içi görüntüleme
* Uygulama içi video oynatma
* Cihaza kaydetme

### Medya optimizasyonu

Fotoğraflar otomatik olarak optimize edilir.

```txt
Fotoğraf → maksimum 1920px / optimize kalite
Video    → yaklaşık 720p / boyut kontrolü
```

Galeride süreli görünürlük ve otomatik temizlik mekanizmaları da bulunmaktadır.

---

# 🔔 Bildirim Sistemi

Bildirim sistemi Firebase Cloud Functions üzerinden çalışır.

Temel akış:

```txt
Uygulamada olay oluşur
        ↓
Firebase
        ↓
Cloud Function
        ↓
Bildirim kaydı
        ↓
Expo Push API
        ↓
Kullanıcının telefonu
```

Desteklenen bildirimler:

* Duyuru
* Ödeme
* Mesaj
* Kurum Zili
* Günlük Rapor
* Galeri
* Anket
* Haftanın Yıldızı
* Rozet
* Yoklama
* Yemek Listesi
* Medikal Bilgi
* Fiziksel Gelişim
* Uyum

Bildirim durumları takip edilebilir:

```txt
pending
sent
no_tokens
error
skipped_empty_body
```

Ayrıca bildirimlere bağlı deep-link yapısı bulunmaktadır.

---

# 💬 İletişim

Kreş, öğretmen ve veli arasındaki iletişim uygulama içine alınmıştır.

### Duyurular

Hedefli duyuru:

* Kurum
* Sınıf
* Öğretmen
* Veli

bazında gönderilebilir.

### Anket

* Anket oluşturma
* Hedef kitle seçimi
* Oylama
* Sonuç görüntüleme
* Bildirim

### Mesajlaşma

Kullanıcılar uygulama içerisinden iletişim kurabilir.

---

# 🔔 Kurum Zili

Kreş yönetiminin tüm kuruma veya belirli kullanıcı gruplarına hızlı bildirim göndermesini sağlar.

---

# 🍽️ Yemek Listesi

Aylık yemek planları yapılandırılmış veri olarak oluşturulur.

Desteklenen yapı:

* Gün
* Kahvaltı
* Öğle yemeği
* Ara öğün
* Açıklama

Liste ve takvim görünümü bulunur.

Aylık plan:

```txt
Taslak
   ↓
Kontrol
   ↓
Ayı Yayınla
   ↓
Veli / Öğretmen
```

şeklinde çalışır.

---

# 📚 Ders Programı

Aylık ders / etkinlik programı yapılandırılmış veriler üzerinden oluşturulur.

* Gün bazlı etkinlik
* Açıklama
* Aylık program
* Takvim görünümü
* Liste görünümü
* Yayınlama
* Yayından kaldırma
* Önceki aydan kopyalama
* Arşiv

Öğretmen kendi sınıfına otomatik bağlanır.

Veli tarafında ise yayınlanmış program günlük özet ekranına otomatik beslenir.

---

# 📄 PDF & Döküman Sistemi

Yumurcak'ın önemli özelliklerinden biri yapılandırılmış veriden otomatik belge üretmesidir.

Tek veri:

```txt
Yemek / Ders / Kurum bilgisi
          ↓
      PDF Renderer
          ↓
       A4 belge
```

Desteklenen belgeler:

* Aylık Yemek Listesi
* Ders Programı
* Aylık Bülten
* Nöbet Çizelgesi
* Personel Görev Listesi
* Servis Listesi
* Doğum Günü Takvimi
* Gezi Formu
* İlaç Takip Formu

PDF sistemi:

* Admin
* Öğretmen
* Veli

tarafında ortak renderer mantığı kullanır.

Tekrar eden ayrı PDF üretim kodları yerine ortak servis mimarisi kullanılmıştır.

---

# 🗂️ İçerik Kütüphaneleri

## Etkinlik Kütüphanesi

Kreşler arasında anonim olarak ortak kullanılabilen etkinlik havuzu bulunur.

* Etkinlik arama
* Otomatik tamamlama
* Yaş grubu standardizasyonu
* Merkezi havuz
* Kreşler arasında anonim veri

## Yemek Kütüphanesi

Benzer şekilde yemek havuzu bulunur.

Amaç öğretmenin her ay içerikleri sıfırdan oluşturmak zorunda kalmamasıdır.

---

# 🤖 Yapay Zeka Günlük Özeti

Öğretmenin girdiği günlük veriler kullanılarak veliye daha doğal bir günlük özet oluşturulması için AI altyapısı hazırlanmıştır.

Veriler:

```txt
Ruh hali
Yemek
Uyku
Tuvalet
Öğretmen notu
        ↓
      AI
        ↓
Doğal günlük özet
```

Amaç; klasik:

> "Bugün yemeğini yedi. Uykusunu uyudu."

gibi mekanik metinler yerine daha doğal ve bağlamlı bir veli iletişimi sağlamaktır.

---

# 💳 Abonelik ve Ödeme Sistemi

Yumurcak, kurumlara öğrenci sayısı üzerinden fiyatlandırılan abonelik modeliyle sunulur. Mevcut ticari uygulama, kurumun sisteme alınmasından itibaren **3 ay ücretsiz kullanım**, bu sürenin ardından ise **öğrenci başına aylık 35 TL** şeklindedir.

### Güncel fiyatlandırma

| Dönem | Ücret |
|---|---:|
| İlk 3 ay | Ücretsiz |
| 4. aydan itibaren | Öğrenci başına aylık 35 TL |

**Hesaplama örnekleri**

| Öğrenci sayısı | Aylık ücret |
|---:|---:|
| 25 | 875 TL |
| 35 | 1.225 TL |
| 50 | 1.750 TL |
| 100 | 3.500 TL |

Ücret, kurumun aktif öğrenci sayısı üzerinden hesaplanır. Kurumla yapılan anlaşmada esas alınacak öğrenci sayısı ve ücretsiz kullanım başlangıç tarihi ayrıca netleştirilir.

### Mevcut tahsilat yöntemi

Şu anda kurum ödemeleri **banka havalesi / EFT ile, kurum için tanımlanan IBAN üzerinden** alınmaktadır. Ödeme alındığında superadmin panelinden tahsilat manuel olarak onaylanır ve kurum aboneliği manuel yönetilir.

### Teknik abonelik altyapısı

* RevenueCat entegrasyonu projede bulunmaktadır.
* Google Play Billing entegrasyonu teknik olarak aktiftir.
* Google Play / RevenueCat üzerinden uygulama içi kendi kendine satın alma akışı şu anda kullanıcı arayüzünde gizlidir; kurumlar uygulama içinden satın alma yapmaz.
* Abonelik yönetimi mevcut aşamada IBAN tahsilatı ve superadmin onayıyla yürütülür.
* Apple In-App Purchase / StoreKit süreci, Android'deki mevcut IBAN tahsilat yönteminden ayrı olarak takip edilir.

### Uygulama içi ödeme ekranının durumu

Kurum yöneticisinin kendi aboneliğini uygulama içinden satın almasını sağlayan eski self-servis ödeme akışı silinmemiş, feature flag ile kapatılmıştır.

**Ayar dosyası:** `src/config/featureFlags.js`

```js
export const SELF_SERVICE_PAYMENT_ENABLED = false;
export const SUPPORT_WHATSAPP = '';
export const SUPPORT_EMAIL = '';
```

| Durum | Uygulamadaki davranış |
|---|---|
| `false` (mevcut) | Yönetici abonelik durumunu ve kurum kullanım bilgilerini görür; uygulama içi satın alma akışı gösterilmez. |
| `true` | Kodda bulunan eski self-servis ödeme ekranı yeniden görünür hâle gelir. Açmadan önce mağaza ürünleri, RevenueCat ve ödeme kuralları ayrıca doğrulanmalıdır. |

> Önemli: RevenueCat ve Google Play Billing entegrasyonunun kodda bulunması, şu anda kurumların Google Play üzerinden ödeme yaptığı anlamına gelmez. Güncel tahsilat yöntemi IBAN'dır; ödeme onayı superadmin tarafından yönetilir.

---

# 🍎 App Store (iOS) Durumu

Android uygulaması Google Play'de yayındadır. iOS yayın ve uygulama içi satın alma süreçleri Android'den ayrı yürütülür; aşağıdaki maddeler son bilinen proje notlarını yansıtır ve App Store Connect üzerinden güncel durum ayrıca doğrulanmalıdır.

```txt
App Store Connect kaydı              ✅
Bundle ID / SKU tanımlandı           ✅
13-inch iPad screenshot'ları         ✅
Primary Category (Business)          ✅
1.0 build submit edildi              ✅ (Ready for Review)
Version Release ayarı                Automatic (onay sonrası otomatik yayın)
Paid Apps Agreement (Business →
Agreements, Tax and Banking)         🟡 BEKLİYOR (2FA SMS kodu gelmiyor)
Apple Subscriptions (RevenueCat
entegrasyonu, Product ID eşleştirme) 🟡 YAPILACAK — bir sonraki version ile
                                          birlikte submit edilecek
```

**Not:** İlk in-app purchase / subscription, App Store Connect kuralı gereği yeni bir app version ile birlikte submit edilmek zorunda. 1.0 zaten review'a gönderildiği için abonelik ürünleri **1.0.1 (veya sonraki) sürüm** ile birlikte eklenecek.

**Bilinen engel:** Apple hesabına 2FA SMS kodu gelmiyor — Paid Apps Agreement onaylanamadığı için Apple ödemeleri (abonelikler) iOS tarafında henüz aktif değil. Çözülene kadar iOS sürümü ücretsiz özelliklerle yayında kalabilir, ödeme/abonelik ekranı yalnızca Android'de aktif tutulabilir.

---

## 🔒 Yönetici Kendi Kendine Ödeme (Feature Flag)

Kurum yöneticisinin uygulama içinden kendi aboneliğini alabilmesi (fiyatlar,
aylık/yıllık paketler, Google Play / RevenueCat satın alma, restore,
promosyon kodu, "1 ay ücretsiz başlat") **şu an kapalıdır.** Kod silinmedi,
sadece gizlendi. Ödemeler IBAN ile alınır ve abonelik superadmin tarafından
manuel tanımlanır (`kaynak: 'manuel_iban'`, "Ödeme Geldi" butonu).

**Ayar dosyası:** `src/config/featureFlags.js`

```js
export const SELF_SERVICE_PAYMENT_ENABLED = false; // true yapınca eski ödeme ekranı geri gelir
export const SUPPORT_WHATSAPP = '';                // örn. '905xxxxxxxxx' (boşsa buton çıkmaz)
export const SUPPORT_EMAIL = '';                   // boşsa buton çıkmaz
```

| Durum | Yönetici ne görür |
| ----- | ----------------- |
| `false` (şu an) | Abonelik durumu, kalan gün, öğrenci kullanımı ve "Abonelik ve Ödeme / iletişime geçin" kartı. Fiyat, paket ve satın alma yok. RevenueCat başlatılmaz. |
| `true` | Eski tam ekran: paketler, fiyatlar, Google Play satın alma, restore, promosyon kodu, demo başlatma. |

### Tekrar aktif etme adımları

1. `src/config/featureFlags.js` içinde `SELF_SERVICE_PAYMENT_ENABLED = true` yap.
2. `database.rules.json` içinde yöneticinin `abonelikler/$kresId` yazma yetkisi
   kapatıldıysa tekrar aç (RevenueCat senkronu ve promosyon için gerekir);
   gerekiyorsa `promosyonKodlari` / `promosyonKullanimlari` yetkilerini de geri ver.
3. RevenueCat entitlement (`YUMURCAK Pro`), Google Play ürünleri ve
   Offering/Package tanımlarının güncel olduğunu kontrol et.
4. Yeni build al ve gerçek cihazda satın alma + restore testi yap.
5. Web yönetim panelinde (`yumurcak-web-panel`) Abonelik sayfası varsa orayı
   da aynı mantıkla kontrol et.

> Not: App Store / Google Play kuralları nedeniyle IBAN bilgisi ve fiyatlar
> uygulama içinde gösterilmez; IBAN ödemesi uygulama dışında (sözleşme,
> WhatsApp, e-posta) yürütülür.

---

# 🔐 Güvenlik & Gizlilik

Yumurcak çocuk verileriyle çalışan bir sistem olduğu için veri izolasyonu temel mimari prensiplerden biridir.

Altyapıda:

* Firebase Authentication
* Firebase Realtime Database
* Firebase Storage
* Rol bazlı erişim
* `kresId` bazlı veri izolasyonu
* Sınıf bazlı erişim
* Veli / çocuk ilişkilendirmesi
* Storage erişim kuralları
* KVKK Aydınlatma Metni
* Gizlilik Politikası
* Kullanım Şartları
* Hesap silme sayfası

bulunmaktadır.

Özellikle farklı kreşlerin birbirlerinin verilerine erişmemesi için kurum bazlı veri izolasyonu uygulanır.

---

# 🏗️ Teknik Mimari

```txt
React Native / Expo
        │
        ├── React Navigation
        ├── Context API
        ├── i18next
        ├── Expo Notifications
        ├── Expo Print
        ├── Expo Sharing
        └── RevenueCat
                │
                ↓
             Firebase
                │
       ┌────────┼────────┐
       ↓        ↓        ↓
     Auth      RTDB    Storage
                         │
                         ↓
                  Cloud Functions
                         │
                         ↓
                    Expo Push
```

---

# 🧩 Kullanılan Teknolojiler

### Mobile

* React Native
* Expo SDK
* React Navigation
* React Native Safe Area
* React Native Keyboard Controller

### Backend

* Firebase Authentication
* Firebase Realtime Database
* Firebase Storage
* Firebase Cloud Functions

### Bildirim

* Expo Notifications
* Expo Push API
* Firebase Cloud Functions

### Monetization

* RevenueCat
* Google Play Billing
* Apple In-App Purchase (ayrı süreç; güncel durumu App Store bölümünden takip edilir)

### Documents

* Expo Print
* Expo Sharing
* HTML → PDF render

### Internationalization

* i18next
* react-i18next
* AsyncStorage

### CI/CD

* GitHub
* GitHub Actions
* EAS Build
* Codemagic

### Store Deployment

* Google Play Console
* App Store Connect

---

# 🖥️ Web Yönetim Paneli

Mobil uygulamaya ek olarak, kreş yöneticileri için **ayrı bir web admin
paneli** geliştirilmektedir: [`yumurcak-web-panel`](https://github.com/furukcell/yumurcak-web-panel).

Panel, mobil koda dokunmadan aynı Firebase projesini (aynı Auth, aynı
Realtime Database, aynı Storage) kullanır — yani veri tek yerde, mobil
ve web aynı veriyi okuyup yazar. Masaüstünden tablo/filtre/toplu işlem
gibi ihtiyaçlar için ayrı bir arayüz olarak kurgulandı.

**Canlı adres:** [https://yumurcak-app.web.app](https://yumurcak-app.web.app)
— giriş, mobil uygulamadaki admin (yönetici) hesabının email/şifresiyle
yapılır; `rol: 'yonetici'` olmayan hesaplar panele giremez.

**Teknoloji:** React + Vite, Ant Design, Firebase JS SDK (web), Firebase
Hosting, GitHub Actions ile otomatik deploy. Detaylı mimari kararları
ve faz planı için bkz. [`docs/web-panel-plan.md`](docs/web-panel-plan.md).

**Durum: Faz 0 – Faz 6 tamamlandı** ✅

```txt
Faz 0 — Proje İskeleti (giriş, rol kontrolü, panel iskeleti)   ✅
Faz 1 — Dashboard + İstatistik                                 ✅
Faz 2 — Çekirdek Yönetim (Çocuk/Öğretmen/Veli/Sınıf CRUD)       ✅
Faz 3 — İletişim (Duyuru/Etkinlik/Anket/Mesajlar)               ✅
Faz 4 — Operasyonel (Yemek/Ders/Nöbet/Personel/Servis + PDF)    ✅
Faz 5 — Finans (Ödemeler)                                       ✅
Faz 6 — Ayarlar (Kurum/Tema/Abonelik/Kurum Zili/Yasal Belgeler) ✅
```

Bilinen kapsam dışı noktalar: Servis aylık istatistik sekmesi ve ayrıca planlanan Muhasebe modülü (Gider Takibi, İzin Yönetimi vb.) henüz tamamlanmadı. Web panelinde gerçek abonelik satın alma yapılmaz; abonelik durumu görüntüleme ve mevcut demo/promosyon akışları bulunur.

Mevcut odak, tamamlanan paneli gerçek kurumların günlük işleyişine sorunsuz biçimde yerleştirmek; kurum personelinin ve velilerin sisteme katılımını sağlamak, kurulum sonrası destek vermek ve kullanım geri bildirimlerini ürüne aktarmaktır.

---

# 🌍 Dil Desteği

Dil altyapısı projede bulunmaktadır. Türkçe ana kullanım dili olarak ele alınır; diğer dillerin tüm ekranlarda eksiksiz ve uçtan uca kullanılabilirliği ayrıca doğrulanmalıdır.

Mevcut altyapı:

```txt
Türkçe   ✅
İngilizce kaynaklar  ✅
Rusça kaynaklar  ✅
Almanca kaynaklar  ✅
Fransızca kaynaklar  ✅
i18next  ✅
LanguageContext  ✅
Dil tercihi saklama  ✅
```

Sonraki adım:

```txt
Ekranların i18n anahtarlarına geçirilmesi
        ↓
Dil seçici
        ↓
Türkçe / İngilizce uçtan uca test
```

Dil sistemi tamamlandığında Yumurcak'ın uluslararası kullanıma uygun altyapısı güçlendirilmiş olacaktır.

---

# 🚀 Gerçek Kurumlarda Kullanım ve Operasyon

Yumurcak artık test/pilot kurum arama aşamasını geride bırakmıştır. Gerçek kurumlarla kurulum ve kullanım süreci başlamıştır.

## Mevcut kurum durumu

| Kurum süreci | Durum | Açıklama |
|---|---|---|
| İlk gerçek kurum | Kullanım durdu | Kurum uygulamayı denedi; velilerin uygulamayı benimsemesi ve aktif kullanıma geçmesi tarafındaki güçlükler nedeniyle devam etmedi. |
| İkinci gerçek kurum | Kurulum tamamlanıyor | Kurum kurulumu ve kullanıma hazırlık süreci devam ediyor. |

Bu iki deneyim birbirinden ayrı değerlendirilmelidir: İlk kurumun bırakma nedeni, velilerin uygulamayı kullanmaya geçişinde yaşanan adaptasyon sorunudur. Bu durum tek başına uygulamanın teknik olarak başarısız olduğu anlamına gelmez; onboarding, eğitim ve veli katılımının güçlendirilmesi gerektiğini gösterir.

## Yeni kurum onboarding süreci

1. Kurum ve yönetici hesabının oluşturulması.
2. Sınıfların, öğretmenlerin, çocukların ve veli hesaplarının tanımlanması.
3. Öğretmen ve yöneticiye uygulama eğitimi verilmesi.
4. Velilerin uygulamayı indirmesi, hesaplarına erişmesi ve temel ekranları kullanmaya başlaması.
5. İlk haftalarda kurumla yakın iletişim kurularak erişim ve kullanım sorunlarının çözülmesi.
6. Günlük takip, duyuru, galeri ve ödeme gibi temel modüllerin kurumun gerçek iş akışına yerleştirilmesi.
7. Kullanım geri bildirimlerinin toplanması ve gerekli ürün iyileştirmelerinin yapılması.

## Operasyonel öncelikler

- Kurulumun yalnızca hesap açılmasıyla bitmemesi; öğretmen ve velilerin aktif kullanıma geçmesi.
- Veli katılımını artıracak kısa ve anlaşılır kullanım anlatımları hazırlamak.
- Kurum yöneticisi için kurulum ve kullanım kontrol listesi oluşturmak.
- İlk 7–14 gün boyunca kurumla düzenli iletişim kurmak.
- Giriş, bildirim, fotoğraf/video yükleme ve günlük rapor gibi kritik akışları gerçek kullanımda izlemek.
- Gelen talepleri hata, kullanım zorluğu ve yeni özellik isteği olarak ayrı sınıflandırmak.
- Kullanımın devamlılığını ve aboneliğe dönüşümü kurum bazında takip etmek.

---

# ✅ Güncel Yapılacaklar

Bu liste eski test/pilot hazırlık maddeleri yerine gerçek kurum onboarding'i ve ticari büyüme sürecini gösterir. Tamamlandığı doğrulanmayan işler açık bırakılmıştır.

### İkinci kurumun devreye alınması

- [ ] Kurum kurulumundaki eksik hesap ve sınıf tanımlarını tamamla.
- [ ] Yönetici ve öğretmenlere kısa uygulama eğitimi ver.
- [ ] Velilere indirme, giriş ve temel kullanım yönergesini ilet.
- [ ] Velilerin uygulamaya giriş ve ilk kullanım durumunu kurumla birlikte takip et.
- [ ] İlk hafta destek ve geri bildirim görüşmesi yap.
- [ ] Günlük rapor, duyuru, galeri ve bildirim akışlarının kurumda kullanıldığını doğrula.

### Ürün ve müşteri başarısı

- [ ] Veli onboarding mesajı ve kısa kullanım kılavuzu hazırla.
- [ ] Kurum yöneticisi için kurulum kontrol listesi hazırla.
- [ ] Öğretmenler için temel kullanım anlatımı hazırla.
- [ ] Kullanım bırakma riskini erken gösterecek kurum takip tablosu oluştur.
- [ ] İlk kurumdan öğrenilen veli adaptasyonu sorunlarına yönelik iyileştirmeleri belirle.
- [ ] Gerçek kullanım sırasında gelen hataları önceliklendirip düzelt.

### Satış ve büyüme

- [ ] İkinci kurumun aktif kullanıma geçişini tamamla.
- [ ] Kurulum ve onboarding sürecini tekrarlanabilir standart hâle getir.
- [ ] Yeni kurum görüşmelerini ve demo süreçlerini sürdür.
- [ ] Ücretli devam kararını ve abonelik başlangıç tarihlerini kurum bazında takip et.

### Apple / iOS — ayrı teknik ve ticari takip

- [ ] App Store Connect'te uygulamanın güncel inceleme/yayın durumunu doğrula.
- [ ] Paid Apps Agreement ve hesap doğrulama durumunu kontrol et.
- [ ] Apple abonelik ürünleri ve RevenueCat eşleştirmesini tamamla.
- [ ] Abonelikli iOS sürümünü Apple incelemesine gönder.

---

# 🗺️ Ürün Yol Haritası

## Faz 1 — Temel Platform

**TAMAMLANDI ✅**

* Firebase
* Authentication
* Roller
* Admin
* Öğretmen
* Veli
* Superadmin
* Kurum yönetimi

## Faz 2 — Günlük Takip

**TAMAMLANDI ✅**

* Günlük rapor
* Yoklama
* Yemek
* Gelişim
* Uyum

## Faz 3 — İletişim

**TAMAMLANDI ✅**

* Duyuru
* Anket
* Mesajlaşma
* Kurum Zili
* Push notification

## Faz 4 — Galeri

**TAMAMLANDI ✅**

* Fotoğraf
* Video
* Optimizasyon
* Görüntüleme
* Kaydetme
* Otomatik temizlik

## Faz 5 — Gelişim & Motivasyon

**TAMAMLANDI ✅**

* Fiziksel gelişim
* Sınıf ortalaması
* Uyum
* Rozet
* Haftanın Yıldızı

## Faz 6 — Dökümanlar

**TAMAMLANDI ✅**

* Aylık yemek listesi
* Ders programı
* Liste / Takvim
* Yayınlama
* Yayından kaldırma
* Geçen ayı kopyalama
* Arşiv
* PDF
* Belge şablonları
* Etkinlik kütüphanesi
* Yemek kütüphanesi
* Öğretmen verimlilik araçları

## Faz 7 — Ticari Sistem

**TAMAMLANDI ✅ (Android) / ✅ TAMAMLANDI (iOS)**

* RevenueCat
* Google Play abonelik
* Pro entitlement
* Paket sistemi
* Apple In-App Purchase (kuruluyor)

## Faz 8 — AI

**TAMAMLANDI ✅**

* AI günlük özet altyapısı

## Faz 9 — Çoklu Dil

* i18n altyapısı
* Türkçe kaynaklar
* İngilizce kaynaklar
* Dil tercihi
* Ekranların i18n sistemine geçirilmesi
* Dil seçici
* Uçtan uca dil testi

  **TAMAMLANDI ✅**

## Faz 10 — Store Yayını ve Gerçek Kurumlara Geçiş

**GERÇEK KURUMLARDA ONBOARDING DEVAM EDİYOR**

```txt
Google Play yayını (Android)        ✅ Yayında
Gerçek kurumlarla çalışma            🟢 Başladı
İlk kurum deneyimi                   ⚠️ Veli adaptasyonu nedeniyle durdu
İkinci kurum kurulumu                🟡 Tamamlanma aşamasında
Kurum içi eğitim ve veli katılımı    🔄 Devam ediyor
Kullanım geri bildirimleri           🔄 Sürekli
Ücretli devam ve abonelik            🎯 Takip edilecek
Yeni kurum kazanımı                  🎯 Büyüme odağı
Apple / iOS                          🟡 Ayrı süreç

---

# 🎯 Yumurcak'ın Bundan Sonraki Hedefi

Artık ana hedef yeni özellik eklemek değildir.

Ana hedef:

> **Yumurcak'ı gerçek kreşlerde düzenli kullanılan, para kazanan ve ölçeklenebilir bir SaaS ürününe dönüştürmek.**

Öncelik sırası:

```txt

1. İkinci kurum kurulumunu tamamla
        ↓
2. Yönetici ve öğretmen eğitimini ver
        ↓
3. Velilerin uygulamaya katılımını sağla
        ↓
4. İlk haftalarda aktif kullanımı takip et
        ↓
5. Kullanım sorunlarını ve geri bildirimleri düzelt
        ↓
6. Kurum onboarding sürecini standartlaştır
        ↓
7. Kurumun ücretli devamını takip et
        ↓
8. Yeni gerçek kurumlar kazan
        ↓
9. Apple / iOS abonelik sürecini tamamla
        ↓
10. Satış ve büyüme
```

---

# 📊 Ürün Vizyonu

Yumurcak yalnızca bir "kreş takip uygulaması" olarak konumlandırılmamaktadır.

Uzun vadeli hedef:

```txt
                    YUMURCAK
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
     Yönetim        Öğretmen         Veli
        │              │              │
        └──────────────┼──────────────┘
                       ↓
                Ortak Veri Sistemi
                       ↓
              Akıllı Kreş Platformu
```

Amaç; kreşin günlük operasyonundan veli iletişimine, doküman üretiminden çocuk gelişimine kadar mümkün olduğunca fazla süreci tek platformda toplamaktır.

---

# 📌 Proje Özeti

**Yumurcak Kreş**, gerçek kreşlerin günlük kullanımına yönelik geliştirilen mobil SaaS platformudur.

### Bugünkü ürün:

```txt
🟢 Ana ürün tamamlandı
🟢 Admin paneli
🟢 Öğretmen paneli
🟢 Veli paneli
🟢 Superadmin
🟢 Firebase backend
🟢 Günlük takip
🟢 Gelişim
🟢 Uyum
🟢 Rozet
🟢 Galeri
🟢 Mesajlaşma
🟢 Duyuru
🟢 Anket
🟢 Bildirim
🟢 Ödeme
🟢 PDF / Döküman
🟢 RevenueCat
🟢 AI günlük özet
🟢 Dil desteği
🟢 Google Play yayını
🟢 App Store (iOS) — review'da
🟡 Apple abonelik altyapısı
🟢 Temel ürün ve modüller
🟢 Gerçek kurumlarla başlangıç
⚠️ İlk kurum veli adaptasyonu nedeniyle kullanımı durdurdu
🟡 İkinci kurum kurulumu tamamlanıyor
🟡 Kurum ve veli onboarding süreci
```

**Yumurcak artık fikir veya prototip aşamasında değildir.**

**Hedef: Gerçek kreşlerde kullanılan, sürdürülebilir abonelik geliri üreten ve zaman içerisinde Türkiye'deki kreşler için kapsamlı bir dijital yönetim platformuna dönüşen bir SaaS ürünü olmaktır.**

---

## 📄 Yasal

Yasal dokümanlar:

* Gizlilik Politikası
* KVKK Aydınlatma Metni
* Kullanım Şartları
* Hesap Silme

`docs/` klasörü altında bulunmaktadır.

---

## 👨‍💻 Geliştirici

**FK Digital**

Yumurcak Kreş, FK Digital tarafından geliştirilen bir ürünüdür.

---

## 🎨 Kreşe Özel Dinamik Uygulama İkonu

Belirli kreşler (örn. sözleşmesinde özel marka/logo talep eden büyük müşteriler) için kullanıcı kendi kreşinin logosuyla eşleşen bir uygulama ikonu görebilir. Bu, ayrı bir uygulama/store kaydı **değil** — tek app, tek bundle id üzerinden `expo-dynamic-app-icon` paketiyle cihaz bazlı ikon değişimi ile sağlanıyor.

### Nasıl çalışıyor

1. Build'e önceden birkaç ikon seti gömülü olarak paketleniyor (`app.json` → `plugins` → `expo-dynamic-app-icon`).
2. Kullanıcı login olduğunda, bağlı olduğu kreşin Firebase kaydındaki `appIconKey` alanına bakılıyor.
3. `appIconKey` bir değere sahipse (örn. `"bilimcocuk"`), `setAppIcon('bilimcocuk')` çağrılıyor ve **o cihazdaki** ikon değişiyor.
4. `appIconKey` boş/tanımsız olan kreşlerin kullanıcılarında hiçbir şey değişmiyor, ikon varsayılan (Yumurcak) olarak kalıyor.
5. İkon tamamen cihaz + login durumuna bağlı: aynı telefonda farklı bir kreşin kullanıcısı giriş yaparsa ikon otomatik olarak o kullanıcının kreşine göre güncellenir (eşleşme yoksa `DEFAULT`'a döner).

### Mevcut ikon setleri

| Kreş | `appIconKey` | Dosya |
|---|---|---|
| Milas Bilim Çocuk Anaokulu | `bilimcocuk` | `assets/brand-icons/bilimcocuk.png` |

### Yeni bir kreşe özel ikon eklemek için

Bu adım **sadece kod/build tarafında** yapılır, Firebase'e yazmak tek başına yeterli değildir (ikonlar build zamanında pakete gömülüyor):

1. `assets/brand-icons/{kresKey}.png` — kare, 1024x1024, sade/temiz logo (poster/splash görseli değil) ekle.
2. `app.json` içindeki `expo-dynamic-app-icon` plugin bloğuna yeni bir entry ekle:
   ```json
   "{kresKey}": {
     "image": "./assets/brand-icons/{kresKey}.png",
     "prerendered": true
   }
   ```
3. `eas build` al ve store'a gönder (bu adım tek seferlik — build'e gömüldükten sonra tekrar build almaya gerek kalmaz, önceki eklenen ikonlar da yeni build'de korunur).
4. Firebase Realtime Database'de ilgili kreşin `kresler/{kresId}/appIconKey` alanına `"{kresKey}"` yaz (bu adım kod gerektirmez, konsoldan elle yapılabilir).

> Not: Yeni ücretli kreş eklendikçe küçük bir güncelleme build'i atmak gerekecek, ama ayrı store kaydı / ayrı bundle id gerekmiyor — tek app olarak devam ediyor.


---

# 🆕 2 Aralık 2026 — Mobil Uygulama Güncellemeleri

Bu bölüm, 2 Aralık 2026 tarihinde mobil uygulamaya eklenen ve mevcut modülleri geliştiren özellikleri özetler. README'nin önceki bölümleri korunmuştur; bu bölüm yeni geliştirmeleri belgelemek için eklenmiştir.

## 💳 Gelişmiş Ödeme ve Aidat Yönetimi

- Ödeme hesaplamaları için ortak yardımcı fonksiyonlar eklendi; yönetici ödeme listesi ortak hesaplama sonuçlarını kullanır.
- Eski sistemden gelen ödenmiş ödeme kayıtlarının hesaplamalarda korunması sağlandı.
- Yönetici için aidat tarifesi ayar ekranı eklendi ve yönetici menüsüne bağlandı.
- Ödeme ekranına aidat tarifesi girişi eklendi.
- Mobil ödeme planları 60 aya kadar desteklenecek şekilde genişletildi.
- Ödeme planlarında bitiş tarihi üzerinden plan oluşturma desteği eklendi.
- Ödeme planı ay sonu ve tahsilat tarihi doğrulamaları düzenlendi.
- Yönetici mobil ekranına kısmi ödeme tahsilat akışı eklendi.
- Güvenli ödeme ve taksit planı yönetimi geliştirildi.
- Velilerin kısmi ödemeleri ve tahsilat geçmişini görüntüleyebilmesi sağlandı.
- Ödeme listesinde filtre etiketleri Türkçeleştirildi ve dar ekranlarda işlem butonlarının yerleşimi iyileştirildi.

## 📣 Duyuru Detayları ve Görüntülenme Takibi

- Veli duyurularında detay modalı eklendi.
- Öğretmen duyurularında detay ve veli görüntülenme durumu modalı eklendi.
- Veli ve öğretmen duyuruyu açtığında görüntülenme takibi yapılması sağlandı.
- Duyuru görüntülenme takibi için güvenli Firebase Cloud Functions çağrıları ve istemci yardımcıları eklendi.
- Duyuru alıcıları gönderim sırasında kayıt altına alınacak şekilde düzenlendi.
- Birden fazla sınıfa gönderilen duyurular için sınıf hedefleme ve alıcı anlık görüntüsü desteği geliştirildi.
- Öğretmenlerin görüntülenme raporlarına yalnızca yetkili oldukları sınıflar kapsamında erişmesi sınırlandırıldı.
- Kurum bilgisi eski kayıtlarda eksik olan bağlı veli hesaplarının da duyuru alıcılarına dahil edilmesi sağlandı.
- Duyuru silindiğinde ilgili takip kayıtlarının temizlenmesi düzenlendi.
- Görüntülenme raporunda çağıran kullanıcının Firebase Auth UID üzerinden çözülmesi ve yetkilendirme tanı kayıtları eklendi.
- Yönetici duyuru detay penceresine hedef kitle, gönderen, tarih, acil duyuru bilgisi ve görüntülenme raporu eklendi.
- Görüntülenme raporunda hedeflenen, görüntüleyen ve görüntülemeyen kişi sayıları ile alıcı bazlı durumların gösterilmesi sağlandı.
- Veli duyuru tarih/saat gösteriminde saniye ve milisaniye biçimindeki zaman damgalarının doğru ayrıştırılması eklendi.

## 🏦 Resmî Belgeler ve Banka Ödeme Bilgileri

- Yönetici ve superadmin abonelik ekranlarında ortak resmî belge ve ödeme bilgileri kartı eklendi.
- Superadmin için belge türü ve adı düzenleme, PDF yükleme/değiştirme/silme ve banka hesap sahibi/IBAN bilgilerini yönetme alanları eklendi.
- Kurum yöneticileri için belgeyi görüntüleme, PDF'yi açma/yazdırma ve IBAN'ı görüntüleyip kopyalama akışı eklendi.
- Superadmin düzenleme kartının abonelik listesinin kaydırılabilir alanında yer alması sağlandı.
- PDF yazdırma desteği eklendi.
- IBAN biçimi, rakam ve kontrol basamağı doğrulaması geliştirildi; doğrulama algoritması mobil JavaScript çalışma ortamıyla uyumlu hâle getirildi.
- Resmî ödeme bilgileri için Realtime Database erişim kuralları güncellendi.
- Resmî PDF dosyaları için Firebase Storage erişim kuralları ve 10 MB dosya sınırı eklendi.

### Ortak veri konumları

```txt
Realtime Database:
platformAyarlar/resmiBelgelerOdeme

Firebase Storage:
resmiBelgelerOdeme/current.pdf
```

### Yetki modeli

- Superadmin: resmî belge ve banka ödeme bilgilerini yönetir.
- Kurum yöneticisi: yayınlanan belge ve ödeme bilgilerini görüntüler; PDF'yi açabilir/yazdırabilir ve IBAN'ı kopyalayabilir.
- Belge ve ödeme bilgileri için Firebase Realtime Database ve Storage kuralları ayrıca uygulanır.

## 🔧 Sunucu ve Yayınlama Notları

Bu güncellemelerin tamamı yalnızca OTA ile devreye girmez:

- Mobil JavaScript ve arayüz değişiklikleri, uyumlu runtime koşullarında OTA ile dağıtılabilir.
- `functions/index.js` değişiklikleri için güncel Firebase Cloud Functions deploy edilmelidir.
- `database.rules.json` değişiklikleri Firebase Realtime Database kurallarına ayrıca yayımlanmalıdır.
- `firebase.storage.rules` değişiklikleri Firebase Storage kurallarına ayrıca yayımlanmalıdır.
- `app.json` veya native yapılandırma değişiklikleri yeni build gerektirip gerektirmediği açısından ayrıca kontrol edilmelidir.

> Not: Bu bölüm Git geçmişindeki kod değişikliklerini belgeler. İlgili Cloud Functions ve Firebase Rules değişikliklerinin canlı projeye deploy edildiği anlamına gelmez.
