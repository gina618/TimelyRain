/// <reference path="./types/index.d.ts" />

interface IAppOption {
  globalData: {
    userInfo?: WechatMiniprogram.UserInfo,
    openid: string | null,
    isAdmin: boolean,
    userCollected: string[],
    userDownloaded: string[],
    userUploaded: string[],
    categories: Array<{ _id: string, name: string, iconClass: string }>,
    materials: any[],
    cloudReady: boolean,
    initPromise?: Promise<void>
  }
  userInfoReadyCallback?: WechatMiniprogram.GetUserInfoSuccessCallback,
}