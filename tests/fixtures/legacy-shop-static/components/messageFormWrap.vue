<template>
  <!-- 关于我们表单 - h5 -->
  <div class="contact-us-from">
    <div class="com-vanform-box contact-us-from-cont">
      <van-form ref="myinfoRef">
        <van-field
          v-model="myInfoForm.firstName"
          type="text"
          name="First Name"
          label="First Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.lastName"
          type="text"
          name="Last Name"
          label="Last Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field v-model="myInfoForm.jobTitle" type="text" name="Job Title" label="Job title" placeholder=" " />
        <van-field
          v-model="myInfoForm.email"
          type="text"
          name="Email"
          label="Email"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.nationStr"
          right-icon="arrow"
          readonly
          name="Nation"
          label="Nation"
          placeholder=" "
          @click="showCompanyPicker = true"
        />
        <!-- phone组合框 -->
        <van-field
          v-model="myInfoForm.countryPhonenumberStr"
          right-icon="arrow"
          readonly
          name="Phone"
          label="Phone"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          class="top-wide"
          @click="showCountryPhonenumberPicker = true"
        />
        <div class="bot-wide-box">
          <div class="van-field__control left" v-show="myInfoForm?.countryPhonenumber">+{{ myInfoForm?.countryPhonenumber }}</div>
          <van-field
            style="padding-top: 0;"
            v-model.trim="myInfoForm.phonenumber"
            type="text"
            name=" "
            label=" "
            placeholder=" "
            class="bot-wide"
            :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
          />
        </div>
        <!-- phone组合框结束 -->
        <van-field
          v-model="myInfoForm.organizationName"
          type="text"
          name="companyName"
          label="Company Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.message"
          type="textarea"
          name="message"
          label="Message"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <p style="font-size: 12px;color: #999999;line-height: 20px;text-align: left;padding: 10px 20px 12px 20px;">Reply within 12 hours</p>
      </van-form>
      <div class="btn-box com-vanform-btn-box">
        <van-button class="com-van-btn round-four" style="width: 100%;" type="primary" size="normal" @click.prevent="fnSave">
          Send Message
        </van-button>
      </div>
    </div>
  </div>
  <!-- 国家下拉框 -->
  <van-popup v-model:show="showCompanyPicker" position="bottom">
    <div class="search-popup-box">
      <div class="search-box">
        <van-search v-model="nationSearchVal" @search="onNationSearch" shape="round" background="transparent" placeholder=" " />
        <div class="search-btn" @click="onNationSearch(nationSearchVal)">seek</div>
      </div>
      <van-picker
        :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
        :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
        :columns="nationShowList"
        :columns-field-names="{ text: 'countryEnglishName' }"
        @confirm="onCompanyConfirm"
        @cancel="showCompanyPicker = false"
      />
    </div>
  </van-popup>
  <!-- 国家phone下拉框 -->
  <van-popup v-model:show="showCountryPhonenumberPicker" position="bottom">
    <div class="search-popup-box">
      <div class="search-box">
        <van-search v-model="nationPhoneSearchVal" @search="onNationPhoneSearch" shape="round" background="transparent" placeholder=" " />
        <div class="search-btn" @click="onNationPhoneSearch(nationPhoneSearchVal)">seek</div>
      </div>
      <van-picker
        :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
        :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
        :columns="nationPhoneShowList"
        :columns-field-names="{ text: 'countryEnglishName' }"
        @confirm="onCountryPhonenumberConfirm"
        @cancel="showCountryPhonenumberPicker = false"
      />
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { Toast } from 'vant';
import { getFlagIconData } from '@/api/shop/flagIcon'
import { messageFormSub } from '@/api/shop/common';
import { FlagIconInfo } from '@/api/types';
const emit = defineEmits(['refreshMessageForm']);

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

const myInfoForm = ref({
  firstName: "",
  lastName: "",
  jobTitle: "",
  email: "",
  nation: "",
  nationStr: "",
  countryPhonenumber: "",
  countryPhonenumberStr: "",
  phonenumber: "",
  organizationName: "",
  message: "",
});

// 所有国家list
const flagIconList = ref<FlagIconInfo[]>([]);
const fnGetFlagIconData = async () => {
  const { data } = await getFlagIconData();
  flagIconList.value = data || [];
  nationShowList.value = [...flagIconList.value];
  nationPhoneShowList.value = [...flagIconList.value];
}
// 国家下拉框
const showCompanyPicker = ref(false);
const onCompanyConfirm = (value, index) => {
  myInfoForm.value.nation = value.countryEnglishName;
  myInfoForm.value.nationStr = value.countryEnglishName;
  // 联动国家phone下拉框
  myInfoForm.value.countryPhonenumber = value.countryPhoneNumber;
  myInfoForm.value.countryPhonenumberStr = value.countryEnglishName;
  showCompanyPicker.value = false;
}
// 国家下拉框搜索
const nationSearchVal = ref("");
const nationShowList = ref([] as any);
const onNationSearch = (val: any) => {
  if(val) {
    // 字母全小写过滤
    let arr = flagIconList.value.filter(item => item.countryEnglishName.toLowerCase().indexOf(val.toLowerCase()) === 0)
    nationShowList.value = [...arr];
  }else {
    nationShowList.value = [...flagIconList.value]
  }
}
// 手机号下拉框
const showCountryPhonenumberPicker = ref(false);
const onCountryPhonenumberConfirm = (value, index) => {
  myInfoForm.value.countryPhonenumber = value.countryPhoneNumber;
  myInfoForm.value.countryPhonenumberStr = value.countryEnglishName;
  // 联动国家下拉框
  myInfoForm.value.nation = value.countryEnglishName;
  myInfoForm.value.nationStr = value.countryEnglishName;
  showCountryPhonenumberPicker.value = false;
}
// 国家phone下拉框搜索
const nationPhoneSearchVal = ref("");
const nationPhoneShowList = ref([] as any);
const onNationPhoneSearch = (val: any) => {
  if(val) {
    // 字母全小写过滤
    let arr = flagIconList.value.filter(item => item.countryEnglishName.toLowerCase().indexOf(val.toLowerCase()) === 0)
    nationPhoneShowList.value = [...arr];
  }else {
    nationPhoneShowList.value = [...flagIconList.value]
  }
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
    await messageFormSub({
      ...myInfoForm.value
    }).then(() => {
      Toast.clear();
      Toast({
        className: 'hierarchy',
        type: 'success',
        message: proxy?.$commonTitObj?.common?.formSuccessHint || '',
        onClose: () => {
          emit("refreshMessageForm"); // 清除数据
        }
      });
    }).catch(() => {
      Toast.clear();
    })
  })
}
onMounted(() => {
  fnGetFlagIconData();
})
</script>

<style lang="scss" scoped>
.contact-us-from-cont {
  padding: 0;
  margin: 0;
}
</style>
