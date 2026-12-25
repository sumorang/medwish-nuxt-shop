<template>
  <!-- 城市合作伙伴 -->
  <NavBarView title="City partner"></NavBarView>
  <div class="city-partner-top">
    <div class="com-content top-content">
      <h3>Global City Partners Recruitment</h3>
      <p v-if="appStore.winW > proxy?.$winW">
        CP is the City Partner who represents Medwish to sale and service hospital<br />
        equipment for the local clients and hospitals.
      </p>
      <p v-else>CP is the City Partner who represents Medwish to sale and service hospital equipment for the local clients and hospitals.</p>
      <div class="btn-cont">
        <div class="cursor btn-item plain" @click="router.push('/financing-services-form')">Apply Now</div>
      </div>
    </div>
  </div>
  <div class="city-partner-video">
    <div class="com-content">
      <iframe
        src="https://www.youtube.com/embed/HzgkEevcBwU"
        title="YouTube video player"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      ></iframe>
    </div>
  </div>
  <div class="city-partner-map">
    <div class="com-content">
      <!-- <div class="map-title">Find Your City Partner</div> -->
      <div class="map-title">MedWish After-sale Service Network Sitelist</div>
      <div class="img-box">
        <!-- <img src="@/assets/images/static/map.png" /> -->
        <div class="google-box" style="width: 100%;height: 800px;position: relative;">
          <input id="pac-input" class="controls" type="text" placeholder="search..." />
          <div id="map" style="width: 100%;height: 100%;"></div>
        </div>
      </div>
    </div>
  </div>
  <div class="city-partner-bottom">
    <div class="com-content">
      <div class="clearfix bottom-item">
        <div class="left-box">
          <h3>What's the requirements?</h3>
          <p>1.Customer Nature: Distributor</p>
          <p>2.Minimum 2-year experienced in medical import-export industry</p>
          <p>3.A team, including salespersons, engineers, and technicians</p>
        </div>
        <div class="right-box">
          <img src="@/assets/images/static/requirement.jpg" />
        </div>
      </div>
      <div class="clearfix bottom-item">
        <div class="left-box">
          <img src="@/assets/images/static/banner_cp_business.jpg" />
        </div>
        <div class="right-box">
          <h3>What's benefit the “CP” can enjoy?</h3>
          <p>1.Exhibition support</p>
          <p>2.Financing services support</p>
          <p>3.After-sales service bonus</p>
          <p>4.Customer resources</p>
          <p>5.Hundreds of professional suppliers</p>
          <p>6.Training support</p>
          <p>7.Online promot</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Loader } from '@googlemaps/js-api-loader';
import NavBarView from "@/views/common/wrap/navBar.vue";
import useAppStore from '@/store/modules/app';
import useUserStore from '@/store/modules/user';
const appStore = useAppStore();
const userStore = useUserStore();
const route = useRoute();
const router = useRouter();
const loader = new Loader({
  apiKey: 'AIzaSyDf_6TaoKycg30L6M6jHrmA091RIfVrrMs',
  version: 'weekly',
  libraries: ['places']
})

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

// 地图初始化 - 35.799503027099526, 103.92299579645238
const centerCoordinate = { lat: 35.799503027099526, lng: 103.92299579645238 } as any;
let map;
const initMap = () => {
  // @ts-ignore
  map = new google.maps.Map(document.getElementById('map'), {
    center: centerCoordinate,
    zoom: 3,
    language: 'en', // en-us
  });
}
// 地图打点
const dotList = [
  {
    title: 'China',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 35.799503027099526,
    lng: 103.92299579645238
  },
  {
    title: 'Mexico',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Mexico</div>
      <div class="dot-cont">Address: Escandón I Secc, Miguel Hidalgo, 11800 Ciudad de México, CDMX</div>
      <div class="dot-cont">Contact: Alfredo Morales</div>
      <div class="dot-cont">Phone: +5215537187040</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 23.736938601044866,
    lng: -102.88981521332202
  },
  {
    title: 'Guanajuato',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Mexico-Guanajuato</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 20.91207990620556,
    lng: -101.12202507907848
  },
  {
    title: 'Jalisco',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Mexico-Jalisco</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 20.17529366881609,
    lng: -103.92133444447124
  },
  {
    title: 'Accra',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Accra</div>
      <div class="dot-cont">Address: Accra</div>
      <div class="dot-cont">Contact: Philip</div>
      <div class="dot-cont">Phone: +233261004172</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 5.558110600422027,
    lng: -0.20505535747720488
  },
  {
    title: 'Nigeria',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Nigeria</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 9.602980036662842,
    lng: 8.226207517050637
  },
  {
    title: 'Addis Ababa',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Ethiopia-Addis Ababa</div>
      <div class="dot-cont">Address: Addis Ababa,Kolfe Keranio,Woreda 09</div>
      <div class="dot-cont">Contact: Lelisa Gelana</div>
      <div class="dot-cont">Phone: +251936234163</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 9.023500595774884,
    lng: 38.75683275924774
  },
  {
    title: 'Luanda',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Angola-Luanda</div>
      <div class="dot-cont">Address: Province: Luanda. Municipality: Viana</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -8.813464683304852,
    lng: 13.229147128856939
  },
  {
    title: 'Dar es Salaam',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Tanzania-Dar es Salaam</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -6.819934837477822,
    lng: 39.25830636832927
  },
  {
    title: 'South Africa',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@South Africa</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -30.780879502589006,
    lng: 24.48595138143846
  },
  {
    title: 'Zimbabwe',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Zimbabwe</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -19.085385626477525,
    lng: 29.715796085076867
  },
  {
    title: 'Cameroon',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Cameroon</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 5.539564331567156,
    lng: 13.136303715012035
  },
  {
    title: 'Namibia',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Namibia</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -21.943321828760705,
    lng: 18.232027586266838
  },
  {
    title: 'Uganda',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Uganda</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 1.4941415147999972,
    lng: 32.02702818721268
  },
  {
    title: 'Davao',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Philippines-Davao</div>
      <div class="dot-cont">Address: Ninoy Aquino Road, Kidapawan city</div>
      <div class="dot-cont">Contact: Jeffery</div>
      <div class="dot-cont">Phone: +639098044641</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 7.072295629158241,
    lng: 125.59516254848555
  },
  {
    title: 'Phnom Penh',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Cambodia-Phnom Penh</div>
      <div class="dot-cont">Address: #52z,Street 402, Sangkat Tomnub Teuk, Khan Chamkarmorn, Phnom Penh,</div>
      <div class="dot-cont">Contact: Khenghong</div>
      <div class="dot-cont">Phone: +85592886747</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 11.568554746635314,
    lng: 104.90664038838688
  },
  {
    title: 'Saudi Arabia',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Saudi Arabia</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 23.729337225472868,
    lng: 45.161679882510825
  },
  {
    title: 'Colombia',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Colombia</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 3.410594190531267,
    lng: -72.61912375270373
  },
  {
    title: 'Guatemala city',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Guatemala-Guatemala city</div>
      <div class="dot-cont">Address: GCCG+93X, 5 Av, Guatemala</div>
      <div class="dot-cont">Contact: Carlos Reyes</div>
      <div class="dot-cont">Phone: +50258652470</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 14.63384598141818,
    lng: -90.50595640855101
  },
  {
    title: 'Chile',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Chile</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -26.970460752423364,
    lng: -70.61853036921985
  },
  {
    title: 'Dominican Republic',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Dominican Republic</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 18.841234476654712,
    lng: -70.29067570570734
  },
  {
    title: 'Honduras',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Honduras</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 14.784382398919984,
    lng: -86.94164883099761
  },
  {
    title: 'Peru',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Peru</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: -10.557154100206262,
    lng: -75.31629383895823
  },
  {
    title: 'Caracas',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Venezuela-Caracas</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 10.487254933363353,
    lng: -66.93090386843929
  },
  {
    title: 'Trinidad and Tobago',
    content: `<div class="com-dot-box">
      <div class="dot-title">MedWish.com@Trinidad and Tobago</div>
      <div class="dot-cont">Contact: Kirk</div>
      <div class="dot-cont">Phone: +1(868)3926990</div>
      <div class="dot-cont">Whatsapp: +8613073336659</div>
    </div>`,
    lat: 10.445531954267176,
    lng: -61.33979661388725
  },
] as any;
const fnDotMap = (lat: any, lng: any, title: any = '', content: any = '') => {
  if(!(lat && lng)) return;
  let dotCoordinate = { lat: lat, lng: lng } as any;
  // @ts-ignore
  let infowindow = new google.maps.InfoWindow({
    content: content || '',
    ariaLabel: title || '',
  });
  // @ts-ignore
  let marker = new google.maps.Marker({
    position: dotCoordinate,
    map,
    title: title || '',
  });
  marker.addListener("click", () => {
    infowindow.open({
      anchor: marker,
      map,
    });
  });
}
const fnDotAllMap = () => {
  if(dotList && dotList.length > 0) {
    dotList.forEach((item: any) => {
      fnDotMap(item?.lat, item?.lng, item?.title, item?.content);
    });
  }
};
// 地图搜索
let mapInp, mapSearchBox;
const initMapInp = () => {
  // Create the search box and link it to the UI element.
  mapInp = document.getElementById("pac-input") as any;
  // @ts-ignore
  mapSearchBox = new google.maps.places.SearchBox(mapInp);
  // @ts-ignore
  map.controls[google.maps.ControlPosition.TOP_LEFT].push(mapInp);

  // Bias the SearchBox results towards current map's viewport.
  map.addListener("bounds_changed", () => {
    mapSearchBox.setBounds(map.getBounds() as any);
  });
  // @ts-ignore
  let markers: google.maps.Marker[] = [];

  // Listen for the event fired when the user selects a prediction and retrieve
  // more details for that place.
  mapSearchBox.addListener("places_changed", () => {
    const places = mapSearchBox.getPlaces();

    if (places.length == 0) {
      return;
    }

    // Clear out the old markers.
    markers.forEach((marker) => {
      marker.setMap(null);
    });
    markers = [];

    // For each place, get the icon, name and location.
    // @ts-ignore
    const bounds = new google.maps.LatLngBounds();

    places.forEach((place) => {
      if (!place.geometry || !place.geometry.location) {
        console.log("Returned place contains no geometry");
        return;
      }

      const icon = {
        url: place.icon as string,
        // @ts-ignore
        size: new google.maps.Size(71, 71),
        // @ts-ignore
        origin: new google.maps.Point(0, 0),
        // @ts-ignore
        anchor: new google.maps.Point(17, 34),
        // @ts-ignore
        scaledSize: new google.maps.Size(25, 25),
      };

      // Create a marker for each place.
      markers.push(
        // @ts-ignore
        new google.maps.Marker({
          map,
          icon,
          title: place.name,
          position: place.geometry.location,
        })
      );

      if (place.geometry.viewport) {
        // Only geocodes have viewport.
        bounds.union(place.geometry.viewport);
      } else {
        bounds.extend(place.geometry.location);
      }
    });
    map.fitBounds(bounds);
  });
}
// seo
const seoObj = ref({} as any);
let schemaScript: HTMLScriptElement | null = null;
let keywordsMeta: HTMLMetaElement | null = null;
let descriptionMeta: HTMLMetaElement | null = null;
// 手动在 <title> 后插入/更新 meta 标签（vue-meta 生成的标签只能追加到 head 末尾）
const fnUpsertMeta = (name: string, content: string) => {
  // 先清理 head 中已存在的同名 meta（含其他页面泄漏的），保证全局只有一份
  document.head.querySelectorAll(`meta[name="${name}"]`).forEach((item) => item.remove());
  const el = document.createElement('meta');
  el.name = name;
  el.setAttribute('data-seo-manual', '1');
  el.content = content || '';
  const titleEl = document.head.querySelector('title');
  document.head.insertBefore(el, titleEl ? titleEl.nextSibling : document.head.firstChild);
  return el;
};
const fnGetSeoData = async () => {
  seoObj.value = {
    pageTittle: '',
    metaName: 'City Partner',
    metaDescription: 'Join the Medwish.com City Partner (CP) Program. We connect global B2B medical equipment buyers with local agents in over 100 countries to facilitate seamless localized procurement, installation, and after-sales technical support.',
    keyWords: 'City Partner',
  };
  //
  if(seoObj.value?.pageTittle) document.title = seoObj.value?.pageTittle + ' | Medwish.com';
  else document.title = (route?.meta?.title as string) || 'Medwish.com';
  // keywords/description 手动插入到 <title> 后面，保证在 head 中位置靠前
  keywordsMeta?.remove();
  descriptionMeta?.remove();
  descriptionMeta = fnUpsertMeta('description', seoObj.value?.metaDescription);
  keywordsMeta = fnUpsertMeta('keywords', seoObj.value?.keyWords);
  // Schema
  const dynamicSchema: Record<string, any> = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "url": window.location.href,
        "name": seoObj.value?.metaName || '',
        "keywords": seoObj.value?.keyWords || '',
        "description": seoObj.value?.metaDescription || '',
        "isPartOf": {
          "@type": "WebSite",
          "name": "Medwish.com",
          "url": "https://www.medwish.com"
        },
      },
      // 企业组织
      {
        "@type": "Organization",
        "name": "MedWish",
        "url": "https://www.medwish.com",
        "logo": "https://www.medwish.com/favicon.ico",
        "contactPoint": {
          "@type": "ContactPoint",
          "telephone": "+86-13073336659",
          "email": "info@medwish.com",
          "availableLanguage": ["English", "Chinese", "Spanish"],
          "contactType": "customer service"
        },
        "certification": ["CE","ISO 13485","FDA"],
        "description": 'MedWish is a leading global B2B supplier of medical devices, providing hospitals worldwide with one-stop solutions that include hospital furniture and medical equipment supply, logistics, payment, financing, hospital construction, and after-sales services. The company holds CE, ISO, and FDA certifications.',
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Aoyang International Building",
          "addressLocality": "Zhangjiagang",
          "addressRegion": "Jiangsu",
          "postalCode": "215600",
          "addressCountry": "CN"
        },
        "sameAs": [
          "https://www.facebook.com/medicalequipmentmarketplace",
          "https://www.youtube.com/@medwishchina"
        ],
        "industry": "Medical Device Supply",
        "foundingLocation": "Suzhou, China"
      }
    ],
  };

  // 手动触发插入Schema，放在 description meta 后面
  schemaScript?.remove();
  document.head.querySelectorAll('script[type="application/ld+json"][data-seo-manual]').forEach((item) => item.remove());
  schemaScript = document.createElement('script');
  schemaScript.type = 'application/ld+json';
  schemaScript.setAttribute('data-seo-manual', '1');
  schemaScript.textContent = JSON.stringify(dynamicSchema);
  document.head.insertBefore(schemaScript, descriptionMeta ? descriptionMeta.nextSibling : null);
}
//
onMounted(async () => {
  await fnGetSeoData();
  //
  await loader.load().then(google => {
    initMap();
    fnDotAllMap();
    initMapInp();
  })
  // initMap();
  // fnDotAllMap();
  // initMapInp();
});
onUnmounted(() => {
  keywordsMeta?.remove();
  descriptionMeta?.remove();
  schemaScript?.remove();
  keywordsMeta = null;
  descriptionMeta = null;
  schemaScript = null;
});
</script>

<style lang="scss" scoped>
.city-partner-top {
  padding: 30px 15px;
  background: url(@/assets/images/static/banner_cp_background.jpg) center no-repeat;
  background-size: cover;
  font-size: 24px;
  line-height: 1.1;
  color: #fff;
  text-align: left;
  h3 {
    font-size: 32px;
    font-weight: bold;
    line-height: 1.2;
    color: #fff;
    margin-top: 10px;
    margin-bottom: 5px;
  }
  p {
    padding: 6px 0;
    font-size: 18px;
    line-height: 1.1;
    color: #fff;
  }
  .btn-cont {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin: 0 auto;
    padding-bottom: 10px;

    .btn-item {
      margin-top: 10px;
      width: 154px;
      height: 68px;
      box-sizing: border-box;
      padding: 20px;
      border: 2px solid #eb4427;
      background-color: #eb4427;
      font-size: 20px;
      line-height: 24px;
      color: #fff;
      text-align: center;
      border-radius: 8px;

      &.plain {
        background-color: transparent;
        border-color: #fff;
      }
    }
  }
}
.city-partner-video {
  padding: 20px 15px;
  background: url(@/assets/images/static/bg_homepage1.jpg) center no-repeat;
  background-size: cover;
  iframe {
    display: block;
    margin: 0 auto;
    max-width: 100%;
    width: 100%;
    height: 320px;
  }
}
.city-partner-map {
  background-color: #bdd1e2;
  padding: 40px 15px 20px;
  .map-title {
    font-size: 24px;
    line-height: 1.2;
    color: #000;
    text-align: center;
    padding-bottom: 10px;
    position: relative;
    &::after {
      content: "";
      display: block;
      position: absolute;
      left: 50%;
      bottom: 0;
      margin-left: -25px;
      width: 50px;
      height: 2px;
      background-color: #000;
    }
  }
  .img-box {
    padding-top: 10px;
  }
  img {
    width: 100%;
    height: auto;
  }
}
.city-partner-bottom {
  padding: 20px 15px 0;
  background-color: #fff;
  font-size: 12px;
  line-height: 1.2;
  color: #000;
  text-align: left;
  .bottom-item {
    padding-bottom: 20px;
    h3 {
      padding: 20px 0 10px;
      font-size: 20px;
      font-weight: bold;
    }
    p {
      padding: 2px 0;
      &:last-child {
        margin-bottom: 10px;
      }
    }
    img {
      width: 100%;
      height: auto;
    }
    .left-box,
    .right-box {
      width: 100%;
    }
  }
}

@media (min-width: $winW) {
  .com-content {
    width: 1440px;
    max-width: calc(100% - 40px);
    margin: 0 auto;
  }
  .city-partner-top {
    padding: 70px 15px;
    h3 {
      font-size: 42px;
      margin-top: 20px;
      margin-bottom: 10px;
    }
    p {
      font-size: 24px;
    }
    .btn-cont {
      flex-direction: row;
      justify-content: flex-start;
      .btn-item {
        margin-top: 30px;
        margin-left: 0;
        margin-right: 20px;
      }
    }
  }
  .city-partner-video {
    padding: 40px 15px;
    iframe {
      width: 960px;
      height: 540px;
    }
  }
  .city-partner-bottom {
    padding: 40px 15px 0;
    font-size: 24px;
    .bottom-item {
      padding-bottom: 40px;
      h3 {
        font-size: 32px;
      }
      p {
        &:last-child {
          margin-bottom: 0;
        }
      }
      .left-box {
        float: left;
        width: calc(50% - 13px);
      }
      .right-box {
        float: right;
        width: calc(50% - 13px);
      }
    }
  }
}

// 地图
:deep.google-box {
  .gm-style-iw-chr {
    padding-top: 12px !important;
  }
  .gm-ui-hover-effect {
    position: absolute !important;
    right: 0 !important;
    top: 0 !important;
    width: 24px !important;
    height: 24px !important;
    &>span {
      padding: 0 !important;
      margin: 0 !important;
      background-color: #000 !important;
    }
  }
  .gm-style-iw-d {
    padding-right: 20px !important;
  }
  .gm-style-iw-ch {
    display: none !important;
  }
  // 搜索框
  #pac-input {
    position: absolute !important;
    z-index: 1 !important;
    left: 40% !important;
    margin-top: 15px !important;
    height: 36px !important;
    width: 300px !important;
    max-width: 90% !important;
  }
  // 街景小人隐藏
  .gm-svpc {
    display: none !important;
  }
  // 地图、卫星图像隐藏
  .gmnoprint.gm-style-mtc-bbw {
    display: none !important;
  }
}
</style>
