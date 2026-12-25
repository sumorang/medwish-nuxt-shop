<template>
  <!-- 金融表单 - h5 -->
  <div class="hospital-form">
    <div class="hospital-form-top">
      <h3>Medwish.com Hospital Turnkey Project</h3>
      <p>Customized Proiect For Your Hospital</p>
      <h6 style="margin-top: 15px;">Enter your information</h6>
      <p>To Get Cutom Quote Upon Your Details</p>
    </div>
    <div class="com-vanform-box hospital-form-cont">
      <van-form ref="myinfoRef">
        <div class="hospital-form-tit">Personal information</div>
        <van-field
          v-model="myInfoForm.firstName"
          type="text"
          name="firstName"
          label="First Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.lastName"
          type="text"
          name="lastName"
          label="Last Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.phonenumber"
          type="text"
          name="phonenumber"
          label="Phone Number"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.email"
          type="text"
          name="email"
          label="Email"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.countryRegion"
          type="text"
          name="countryRegion"
          label="Country/Region"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <div class="hospital-form-tit">Hospital information</div>
        <van-field
          v-model="myInfoForm.hospitalName"
          type="text"
          name="hospitalName"
          label="Your hospital name(Please fill in complete information to ensure better service)"
          placeholder=" "
        />
        <van-field
          v-model="myInfoForm.purchaseForHospitalQuestion"
          right-icon="arrow"
          readonly
          name="purchaseForHospitalQuestion"
          label="Do you purchase for the new construction of the hospital or the expansion of the hospital?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showPurchaseForHospitalQuestionPicker = true"
        />
        <van-popup v-model:show="showPurchaseForHospitalQuestionPicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="purchaseForHospitalQuestionList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onPurchaseForHospitalQuestionConfirm"
            @cancel="showPurchaseForHospitalQuestionPicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.hospitaiOpenWhen"
          right-icon="arrow"
          readonly
          name="hospitaiOpenWhen"
          label="When your hospitai open?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showHospitaiOpenWhenPicker = true"
        />
        <van-popup v-model:show="showHospitaiOpenWhenPicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="yearList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onHospitaiOpenWhenConfirm"
            @cancel="showHospitaiOpenWhenPicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.hospitalBedsHave"
          right-icon="arrow"
          readonly
          name="hospitalBedsHave"
          label="How many beds dose your hospital have?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showHospitalBedsHavePicker = true"
        />
        <van-popup v-model:show="showHospitalBedsHavePicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="hospitalBedsHaveList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onHospitalBedsHaveConfirm"
            @cancel="showHospitalBedsHavePicker = false"
          />
        </van-popup>
        <!--  -->
      </van-form>
      <div class="btn-box com-vanform-btn-box">
        <van-button class="com-van-btn round-four" style="width: 100%;" type="primary" size="normal" @click.prevent="fnSave">
          {{ proxy?.$commonTitObj?.common?.saveText || '' }}
        </van-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Toast } from 'vant';
import { hospitalFormSub } from '@/api/shop/common';
const router = useRouter();

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

const myInfoForm = ref({
  firstName: "",
  lastName: "",
  phonenumber: "",
  email: "",
  countryRegion: "",
  hospitalName: "",
  purchaseForHospitalQuestion: "",
  hospitaiOpenWhen: "",
  hospitalBedsHave: "",
});
// 下拉框
const showPurchaseForHospitalQuestionPicker = ref(false);
const purchaseForHospitalQuestionList = ref([{
  name: 'Purchase for the new construction of the hospital'
}, {
  name: 'Expansion of the hospital'
}]);
const onPurchaseForHospitalQuestionConfirm = (value) => {
  myInfoForm.value.purchaseForHospitalQuestion = value?.name;
  showPurchaseForHospitalQuestionPicker.value = false;
}
const showHospitaiOpenWhenPicker = ref(false);
const yearList = ref([{
  name: '2020'
}, {
  name: '2021'
}, {
  name: '2022'
}, {
  name: '2023'
}, {
  name: '2024'
}]);
const onHospitaiOpenWhenConfirm = (value) => {
  myInfoForm.value.hospitaiOpenWhen = value?.name;
  showHospitaiOpenWhenPicker.value = false;
}
const showHospitalBedsHavePicker = ref(false);
const hospitalBedsHaveList = ref([{
  name: '10-30beds'
}, {
  name: '31-60beds'
}, {
  name: '61-90beds'
}, {
  name: '91 up'
}]);
const onHospitalBedsHaveConfirm = (value) => {
  myInfoForm.value.hospitalBedsHave = value?.name;
  showHospitalBedsHavePicker.value = false;
}
// 提交
const myinfoRef = ref();
const fnSave = () => {
  myinfoRef.value?.validate().then(async () => {
    Toast.loading({
      className: 'hierarchy',
      duration: 0,
      forbidClick: true,
      // message: "loading...",
    });
    await hospitalFormSub({
      ...myInfoForm.value
    }).then(() => {
      Toast.clear();
      Toast({
        className: 'hierarchy',
        type: 'success',
        message: proxy?.$commonTitObj?.common?.formSuccessHint || '',
        onClose: () => {
          router.go(-1);
        }
      });
    }).catch(() => {
      Toast.clear();
    })
  })
}
</script>

<style lang="scss" scoped>
.van-hairline--bottom {
  margin: 11px 20px 0;
}
//
.hospital-form-top {
  padding: 20px 20px 0;
  font-size: 14px;
  line-height: 1.2;
  color: #897e7e;
  text-align: left;
  h3 {
    font-size: 20px;
    line-height: 1.2;
    color: #333;
  }
  h6 {
    font-size: 16px;
    line-height: 1.2;
    color: #333;
  }
}
.hospital-form-tit {
  font-size: 16px;
  line-height: 1.2;
  color: var(--theme-green);
  text-align: left;
  padding: 15px 20px 0;
}
</style>
