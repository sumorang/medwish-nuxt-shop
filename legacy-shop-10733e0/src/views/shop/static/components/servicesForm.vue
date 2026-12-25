<template>
  <!-- 金融表单 - pc -->
  <div class="financing-services-pc-form-box">
    <div class="com-form-box financing-services-pc-form">
      <el-form ref="myinfoRef" :model="myInfoForm" :rules="myInfoRules" label-position="top">
        <el-row :gutter="0">
          <el-col :span="12">
            <el-form-item label="First Name" prop="firstName" style="width: 77%;">
              <el-input v-model="myInfoForm.firstName" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Last Name" prop="lastName" style="width: 77%;">
              <el-input v-model="myInfoForm.lastName" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Email" prop="email" style="width: 77%;">
              <el-input v-model="myInfoForm.email" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Country" prop="country" style="width: 77%;">
              <el-input v-model="myInfoForm.country" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Telephone" prop="telephone" style="width: 77%;">
              <el-input v-model="myInfoForm.telephone" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Whatsapp" prop="whatsapp" style="width: 77%;">
              <el-input v-model="myInfoForm.whatsapp" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Company Name" prop="companyName" style="width: 77%;">
              <el-input v-model="myInfoForm.companyName" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Company Address" prop="companyAddress" style="width: 77%;">
              <el-input v-model="myInfoForm.companyAddress" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
        </el-row>
        <el-divider></el-divider>
        <el-row :gutter="0">
          <el-col :span="12">
            <el-form-item label="Are you?" prop="areYou" style="width: 95%;" class="com-column-radio">
              <el-radio-group v-model="myInfoForm.areYou" size="">
                <el-radio v-for="item in rolesList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item
              label="What kind of product are you interested in?"
              prop="whatKindOfProductAreYouInterestedIn"
              style="width: 95%;"
              class="com-column-radio"
            >
              <el-radio-group v-model="myInfoForm.whatKindOfProductAreYouInterestedIn" size="">
                <el-radio v-for="item in productList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="What about your company revenue?" prop="whatAboutYourCompanyRevenue" style="width: 95%;" class="com-column-radio">
              <el-radio-group v-model="myInfoForm.whatAboutYourCompanyRevenue" size="">
                <el-radio v-for="item in incomeList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Do you import from China Before?" prop="doYouImportFromChinaBefore" style="width: 95%;" class="com-column-radio">
              <el-radio-group v-model="myInfoForm.doYouImportFromChinaBefore" size="">
                <el-radio v-for="item in entranceList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="Which Service Do You Apply?" prop="whichServiceDoYouApply" style="width: 95%;" class="com-column-radio">
              <el-radio-group v-model="myInfoForm.whichServiceDoYouApply" size="">
                <el-radio v-for="item in serveList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
        <el-divider></el-divider>
        <el-row :gutter="0">
          <el-col :span="12">
            <el-form-item label="How Much Do You Apply? ($50,000-$1,000,000)" prop="howMuchDoYouApply" style="width: 77%;">
              <el-input v-model="myInfoForm.howMuchDoYouApply" type="text" size="" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Credit Period" prop="creditPeriod" style="width: 95%;" class="com-column-radio">
              <el-radio-group v-model="myInfoForm.creditPeriod" size="">
                <el-radio v-for="item in promptList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
        <div class="btn-box" style="text-align: center;">
          <van-button
            class="com-van-btn round-four freedom"
            style="min-width:212px; margin: 0 auto; margin-top: 10px;"
            type="primary"
            size="normal"
            @click.prevent="fnSave"
          >
            {{ proxy?.$commonTitObj?.common?.saveText || '' }}
          </van-button>
        </div>
      </el-form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Toast } from 'vant';
import { financingServicesFormSub } from '@/api/shop/common';
const router = useRouter();

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

const myInfoForm = ref({
  firstName: "",
  lastName: "",
  email: "",
  country: "",
  telephone: "",
  whatsapp: "",
  companyName: "",
  companyAddress: "",
  areYou: "Distributor",
  whatKindOfProductAreYouInterestedIn: "Hospital Furniture",
  whatAboutYourCompanyRevenue: "0-$50,000",
  doYouImportFromChinaBefore: "Yes",
  whichServiceDoYouApply: "Order Financing",
  howMuchDoYouApply: "",
  creditPeriod: "90 Days",
});
const myInfoRules = {
  firstName: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  lastName: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  email: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  country: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  telephone: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  companyName: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  companyAddress: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  areYou: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  whatKindOfProductAreYouInterestedIn: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  whatAboutYourCompanyRevenue: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  doYouImportFromChinaBefore: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  whichServiceDoYouApply: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  creditPeriod: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
};
// 下拉框
const rolesList = ref([{
  name: 'Distributor'
}, {
  name: 'Hopsital'
}, {
  name: 'Other'
}]);
const productList = ref([{
  name: 'Hospital Furniture'
}, {
  name: 'Medical Instrument'
}, {
  name: 'Medical Disposable'
}, {
  name: 'Other'
}]);
const incomeList = ref([{
  name: '0-$50,000'
}, {
  name: '$50,001-$99,999'
}, {
  name: '$100,000-$199,999'
}, {
  name: '$200,000-$300,000'
}, {
  name: 'More Than $300,000'
}]);
const entranceList = ref([{
  name: 'Yes'
}, {
  name: 'No'
}]);
const serveList = ref([{
  name: 'Order Financing'
}, {
  name: 'Project Financing'
}]);
const promptList = ref([{
  name: '90 Days'
}, {
  name: '120 Days'
}]);
// 提交
const myinfoRef = ref();
const fnSave = () => {
  myinfoRef.value?.validate(async (valid: boolean, fields: any) => {
    if (valid) {
      Toast.loading({
        className: 'hierarchy',
        duration: 0,
        forbidClick: true,
        // message: "loading...",
      });
      await financingServicesFormSub({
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
    }
  });
};
</script>

<style lang="scss" scoped>
.financing-services-pc-form-box {
  background: url(@/assets/images/static/bg_homepage1.jpg) center no-repeat;
  background-size: cover;
  box-sizing: border-box;
  padding: 20px 0;
  .financing-services-pc-form {
    width: 1360px;
    max-width: calc(100% - 40px);
    margin: 0 auto;
    border-radius: 8px;
    box-shadow: #c8d4e4 0px 0px 14px -4px;
    background-color: #fff;
    padding: 30px;
  }
}
</style>
