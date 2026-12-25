<template>
  <!-- 金融表单 - h5 -->
  <div class="financing-services-form">
    <NavBarView title="Financing Service"></NavBarView>
    <div class="com-vanform-box financing-services-form-cont">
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
          v-model="myInfoForm.country"
          type="text"
          name="Country"
          label="Country"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.telephone"
          type="text"
          name="Telephone"
          label="Telephone"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field v-model="myInfoForm.whatsapp" type="text" name="Whatsapp" label="Whatsapp" placeholder=" " />
        <van-field
          v-model="myInfoForm.companyName"
          type="text"
          name="Company Name"
          label="Company Name"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <van-field
          v-model="myInfoForm.companyAddress"
          type="text"
          name="Company Address"
          label="Company Address"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.inputHint || '' }]"
        />
        <div class="van-hairline--bottom"></div>
        <van-field
          v-model="myInfoForm.areYou"
          right-icon="arrow"
          readonly
          name="areYou"
          label="Are you?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showRolesPicker = true"
        />
        <van-popup v-model:show="showRolesPicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="rolesList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onRolesConfirm"
            @cancel="showRolesPicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.whatKindOfProductAreYouInterestedIn"
          right-icon="arrow"
          readonly
          name="whatKindOfProductAreYouInterestedIn"
          label="What kind of product are you interested in?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showProductPicker = true"
        />
        <van-popup v-model:show="showProductPicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="productList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onProductConfirm"
            @cancel="showProductPicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.whatAboutYourCompanyRevenue"
          right-icon="arrow"
          readonly
          name="whatAboutYourCompanyRevenue"
          label="What about your company revenue?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showIncomePicker = true"
        />
        <van-popup v-model:show="showIncomePicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="incomeList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onIncomeConfirm"
            @cancel="showIncomePicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.doYouImportFromChinaBefore"
          right-icon="arrow"
          readonly
          name="doYouImportFromChinaBefore"
          label="Do you import from China Before?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showEntrancePicker = true"
        />
        <van-popup v-model:show="showEntrancePicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="entranceList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onEntranceConfirm"
            @cancel="showEntrancePicker = false"
          />
        </van-popup>
        <van-field
          v-model="myInfoForm.whichServiceDoYouApply"
          right-icon="arrow"
          readonly
          name="whichServiceDoYouApply"
          label="Which Service Do You Apply?"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showServePicker = true"
        />
        <van-popup v-model:show="showServePicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="serveList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onServeConfirm"
            @cancel="showServePicker = false"
          />
        </van-popup>
        <div class="van-hairline--bottom"></div>
        <van-field
          v-model="myInfoForm.howMuchDoYouApply"
          type="text"
          name="howMuchDoYouApply"
          label="How Much Do You Apply? ($50,000-$1,000,000)"
          placeholder=" "
        />
        <van-field
          v-model="myInfoForm.creditPeriod"
          right-icon="arrow"
          readonly
          name="creditPeriod"
          label="Credit Period"
          placeholder=" "
          required
          :rules="[{ required: true, message: proxy?.$commonTitObj?.common?.selectHint || '' }]"
          @click="showPromptPicker = true"
        />
        <van-popup v-model:show="showPromptPicker" position="bottom">
          <van-picker
            :confirm-button-text="proxy?.$commonTitObj?.common?.confirmText || ''"
            :cancel-button-text="proxy?.$commonTitObj?.common?.cancelText || ''"
            :columns="promptList"
            :columns-field-names="{ text: 'name' }"
            @confirm="onPromptConfirm"
            @cancel="showPromptPicker = false"
          />
        </van-popup>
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
import { financingServicesFormSub } from '@/api/shop/common';
import NavBarView from "@/views/common/wrap/navBar.vue";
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
  areYou: "",
  whatKindOfProductAreYouInterestedIn: "",
  whatAboutYourCompanyRevenue: "",
  doYouImportFromChinaBefore: "",
  whichServiceDoYouApply: "",
  howMuchDoYouApply: "",
  creditPeriod: "",
});
// 下拉框
const showRolesPicker = ref(false);
const rolesList = ref([{
  name: 'Distributor'
}, {
  name: 'Hopsital'
}, {
  name: 'Other'
}]);
const onRolesConfirm = (value) => {
  myInfoForm.value.areYou = value?.name;
  showRolesPicker.value = false;
}
const showProductPicker = ref(false);
const productList = ref([{
  name: 'Hospital Furniture'
}, {
  name: 'Medical Instrument'
}, {
  name: 'Medical Disposable'
}, {
  name: 'Other'
}]);
const onProductConfirm = (value) => {
  myInfoForm.value.whatKindOfProductAreYouInterestedIn = value?.name;
  showProductPicker.value = false;
}
const showIncomePicker = ref(false);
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
const onIncomeConfirm = (value) => {
  myInfoForm.value.whatAboutYourCompanyRevenue = value?.name;
  showIncomePicker.value = false;
}
const showEntrancePicker = ref(false);
const entranceList = ref([{
  name: 'Yes'
}, {
  name: 'No'
}]);
const onEntranceConfirm = (value) => {
  myInfoForm.value.doYouImportFromChinaBefore = value?.name;
  showEntrancePicker.value = false;
}
const showServePicker = ref(false);
const serveList = ref([{
  name: 'Order Financing'
}, {
  name: 'Project Financing'
}]);
const onServeConfirm = (value) => {
  myInfoForm.value.whichServiceDoYouApply = value?.name;
  showServePicker.value = false;
}
const showPromptPicker = ref(false);
const promptList = ref([{
  name: '90 Days'
}, {
  name: '120 Days'
}]);
const onPromptConfirm = (value) => {
  myInfoForm.value.creditPeriod = value?.name;
  showPromptPicker.value = false;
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
  })
}
</script>

<style lang="scss" scoped>
.van-hairline--bottom {
  margin: 11px 20px 0;
}
</style>
