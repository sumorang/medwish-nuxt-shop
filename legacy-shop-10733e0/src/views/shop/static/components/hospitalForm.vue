<template>
  <!-- 文章表单 - pc -->
  <div class="hospital-pc-form-box">
    <div class="com-form-box hospital-pc-form">
      <div class="hospital-form-top">
        <h3>Medwish.com Hospital Turnkey Project</h3>
        <p>Customized Proiect For Your Hospital</p>
        <h6 style="margin-top: 15px;">Enter your information</h6>
        <p>To Get Cutom Quote Upon Your Details</p>
      </div>
      <el-form ref="myinfoRef" :model="myInfoForm" :rules="myInfoRules" label-position="top">
        <div class="hospital-form-tit">Personal information</div>
        <el-row :gutter="0">
          <el-col :span="12">
            <el-form-item label="First Name" prop="firstName" style="width: 77%;">
              <el-input v-model="myInfoForm.firstName" type="text" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Last Name" prop="lastName" style="width: 77%;">
              <el-input v-model="myInfoForm.lastName" type="text" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Phone Number" prop="phonenumber" style="width: 77%;">
              <el-input v-model="myInfoForm.phonenumber" type="text" auto-complete="off" placeholder="US+1 Enter your phone number"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Email" prop="email" style="width: 77%;">
              <el-input v-model="myInfoForm.email" type="text" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Country/Region" prop="countryRegion" style="width: 77%;">
              <el-input v-model="myInfoForm.countryRegion" type="text" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
        </el-row>
        <div class="hospital-form-tit">Hospital information</div>
        <el-row :gutter="0">
          <el-col :span="24">
            <el-form-item
              label="Your hospital name(Please fill in complete information to ensure better service)"
              prop="hospitalName"
              style="width: 100%;"
            >
              <el-input style="width: 38.5%;" v-model="myInfoForm.hospitalName" type="text" auto-complete="off" placeholder=" "></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item
              label="Do you purchase for the new construction of the hospital or the expansion of the hospital?"
              prop="purchaseForHospitalQuestion"
              style="width: 95%;"
              class="com-column-radio"
            >
              <el-radio-group v-model="myInfoForm.purchaseForHospitalQuestion">
                <el-radio v-for="item in purchaseForHospitalQuestionList" :key="item.name" :label="item.name"></el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="hospitaiOpenWhen" label="When your hospitai open?">
              <el-select v-model="myInfoForm.hospitaiOpenWhen" size="large" filterable clearable placeholder=" " style="width: 38.5%">
                <el-option v-for="item in yearList" :key="item.name" :label="item.name" :value="item.name" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="hospitalBedsHave" label="How many beds dose your hospital have?">
              <el-select v-model="myInfoForm.hospitalBedsHave" size="large" filterable clearable placeholder=" " style="width: 38.5%">
                <el-option v-for="item in hospitalBedsHaveList" :key="item.name" :label="item.name" :value="item.name" />
              </el-select>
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
  purchaseForHospitalQuestion: "Purchase for the new construction of the hospital",
  hospitaiOpenWhen: "",
  hospitalBedsHave: "",
});
const myInfoRules = {
  firstName: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  lastName: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  phonenumber: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  email: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  countryRegion: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.inputHint || '' }],
  purchaseForHospitalQuestion: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  hospitaiOpenWhen: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
  hospitalBedsHave: [{ required: true, trigger: 'blur', message: proxy?.$commonTitObj?.common?.selectHint || '' }],
};
// 下拉框
const purchaseForHospitalQuestionList = ref([{
  name: 'Purchase for the new construction of the hospital'
}, {
  name: 'Expansion of the hospital'
}]);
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
const hospitalBedsHaveList = ref([{
  name: '10-30beds'
}, {
  name: '31-60beds'
}, {
  name: '61-90beds'
}, {
  name: '91 up'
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
    }
  });
};
</script>

<style lang="scss" scoped>
.hospital-form-top {
  padding-bottom: 10px;
  font-size: 14px;
  line-height: 1.2;
  color: #897e7e;
  text-align: left;
  h3 {
    font-size: 28px;
    line-height: 1.2;
    color: #333;
  }
  h6 {
    font-size: 18px;
    line-height: 1.2;
    color: #333;
  }
}
.hospital-form-tit {
  font-size: 16px;
  line-height: 1.2;
  color: var(--theme-green);
  text-align: left;
  padding: 30px 0 10px;
}
.hospital-pc-form-box {
  background: url(@/assets/images/static/bg_homepage1.jpg) center no-repeat;
  background-size: cover;
  box-sizing: border-box;
  padding: 20px 0;
  .hospital-pc-form {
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
