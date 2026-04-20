// pages/profile/profile.ts

interface PageData {
  userName: string
  userDesc: string
  avatarUrl: string
  identityText: string
  badgeText: string
  isAdminUser: boolean
  collectCount: number
  shareCount: number
  viewCount: number
  uploadCount: number
  collectedMaterials: Array<any>
  downloadedMaterials: Array<any>
  uploadedMaterials: Array<any>
  showCollected: boolean
  showDownloaded: boolean
  showUploaded: boolean
}

const ADMIN_OPENID = 'omH9X12oHtefZD4BMPZfHhN8ORgU'
const PROFILE_IDENTITY_CACHE_KEY = 'profileIdentityCache'
const PROFILE_CLOUD_COLLECTION = 'user_profiles'

function getAuthorDisplayName(item: any, currentUserOpenid: string) {
  const uploaderOpenid = String((item && (item._openid || item.author)) || '')
  if (uploaderOpenid === ADMIN_OPENID) {
    return 'TimelyRain'
  }
  if (uploaderOpenid && uploaderOpenid === currentUserOpenid) {
    return '我分享的'
  }
  return String((item && item.nickname) || '').trim() || '细无声'
}

Page<PageData, any>({
  data: {
    userName: '时雨学子',
    userDesc: '欢迎来到时雨学库',
    avatarUrl: '',
    identityText: '时雨学子',
    badgeText: '拾雨人',
    isAdminUser: false,
    collectCount: 0,
    shareCount: 0,
    viewCount: 0,
    uploadCount: 0,
    collectedMaterials: [],
    downloadedMaterials: [],
    uploadedMaterials: [],
    showCollected: false,
    showDownloaded: false,
  },

  onLoad() {
    const cachedIdentity = wx.getStorageSync(PROFILE_IDENTITY_CACHE_KEY)
    if (cachedIdentity && typeof cachedIdentity === 'object') {
      this.applyPageData({
        userName: cachedIdentity.userName || '时雨学子',
        userDesc: cachedIdentity.userDesc || '欢迎来到时雨学库',
        avatarUrl: cachedIdentity.avatarUrl || '',
        identityText: cachedIdentity.identityText || '时雨学子',
        badgeText: cachedIdentity.badgeText || '拾雨人',
        isAdminUser: !!cachedIdentity.isAdminUser,
      })
      return
    }

    // 首次加载先渲染占位，避免页面空白
    this.applyPageData({
      userName: '时雨学子',
      userDesc: '正在获取用户信息',
      identityText: '时雨学子',
      badgeText: '拾雨人',
      isAdminUser: false,
    })
  },

  async saveProfileToCloud(openid: string, profile: any) {
    if (!openid) return
    const db = wx.cloud.database()
    const payload = {
      openid: openid,
      nickName: String((profile && profile.nickName) || '时雨学子'),
      avatarUrl: String((profile && profile.avatarUrl) || ''),
      updateTime: db.serverDate()
    }
    try {
      const existed = await db.collection(PROFILE_CLOUD_COLLECTION).where({ openid: openid }).limit(1).get()
      const row = existed.data && existed.data.length ? existed.data[0] : null
      if (row && row._id) {
        await db.collection(PROFILE_CLOUD_COLLECTION).doc(row._id).update({ data: payload })
      } else {
        await db.collection(PROFILE_CLOUD_COLLECTION).add({
          data: {
            ...payload,
            createTime: db.serverDate()
          }
        })
      }
    } catch (err) {
      console.error('saveProfileToCloud fail', err)
    }
  },

  onAvatarTap() {
    wx.showActionSheet({
      itemList: ['微信授权头像昵称', '上传自定义头像'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.onGetUserProfile()
        } else if (res.tapIndex === 1) {
          this.onChooseCustomAvatar()
        }
      }
    })
  },

  async onGetUserProfile() {
    wx.getUserProfile({
      desc: '用于完善个人中心昵称和头像',
      success: async (res) => {
        const app = getApp<IAppOption>()
        const openid = await this.ensureOpenid()
        const userInfo = res && res.userInfo ? res.userInfo : null
        if (!userInfo) {
          wx.showToast({ title: '获取用户信息失败', icon: 'error' })
          return
        }
        app.globalData.userInfo = userInfo
        wx.setStorageSync('userInfo', userInfo)
        await this.saveProfileToCloud(openid, userInfo)
        await this.initUserData()
        wx.showToast({ title: '资料已更新', icon: 'success' })
      },
      fail: (err) => {
        console.error('onGetUserProfile fail', err)
        wx.showToast({ title: '未授权获取信息', icon: 'none' })
      }
    })
  },

  async onChooseCustomAvatar() {
    const openid = await this.ensureOpenid()
    if (!openid) {
      wx.showToast({ title: '请先登录后再设置头像', icon: 'none' })
      return
    }
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: async (res) => {
        const files = res && res.tempFiles ? res.tempFiles : []
        const file = files.length ? files[0] : null
        const tempPath = file && file.tempFilePath ? String(file.tempFilePath) : ''
        if (!tempPath) {
          wx.showToast({ title: '未选择图片', icon: 'none' })
          return
        }
        const extMatch = tempPath.match(/\.([a-zA-Z0-9]+)$/)
        const ext = extMatch && extMatch[1] ? extMatch[1].toLowerCase() : 'jpg'
        const cloudPath = `avatars/${openid}-${Date.now()}.${ext}`
        wx.showLoading({ title: '上传头像中...' })
        try {
          const uploadRes: any = await wx.cloud.uploadFile({ filePath: tempPath, cloudPath: cloudPath })
          const avatarUrl = uploadRes && uploadRes.fileID ? String(uploadRes.fileID) : ''
          if (!avatarUrl) {
            wx.showToast({ title: '上传失败', icon: 'error' })
            return
          }
          const oldUser = wx.getStorageSync('userInfo') || {}
          const newUserInfo = {
            ...oldUser,
            avatarUrl: avatarUrl,
            nickName: oldUser.nickName || '时雨学子'
          }
          const app = getApp<IAppOption>()
          app.globalData.userInfo = newUserInfo
          wx.setStorageSync('userInfo', newUserInfo)
          await this.saveProfileToCloud(openid, newUserInfo)
          await this.initUserData()
          wx.showToast({ title: '头像已更新', icon: 'success' })
        } catch (err) {
          console.error('onChooseCustomAvatar fail', err)
          wx.showToast({ title: '上传头像失败', icon: 'error' })
        } finally {
          wx.hideLoading()
        }
      },
      fail: (err) => {
        console.error('chooseMedia fail', err)
      }
    })
  },

  async onShow() {
    try {
      await this.initUserData()
    } catch (err) {
      console.error('profile onShow 执行失败', err)
      this.applyPageData({
        userName: '时雨学子',
        userDesc: '暂未获取到身份信息',
        avatarUrl: '',
        identityText: '时雨学子',
        badgeText: '拾雨人',
        isAdminUser: false,
      })
    }
  },

  applyPageData(data: Partial<PageData>) {
    console.log('正在更新统计数据:', data)
    this.setData(data)
  },

  async ensureOpenid() {
    const app = getApp<IAppOption>()
    const existedOpenid = app.globalData && app.globalData.openid ? String(app.globalData.openid) : ''
    if (existedOpenid) {
      return existedOpenid
    }

    try {
      const res = await wx.cloud.callFunction({ name: 'getOpenid' })
      const result: any = res && (res as any).result ? (res as any).result : {}
      const openid = String((result && result.openid) || '')
      app.globalData.openid = openid || null
      return openid
    } catch (err) {
      console.error('ensureOpenid 调用 getOpenid 失败', err)
      return ''
    }
  },

  async initUserData() {
    const userInfo = wx.getStorageSync('userInfo')
    const openid = await this.ensureOpenid()

    if (!openid) {
      this.applyPageData({
        userName: (userInfo && userInfo.nickName) || '时雨学子',
        userDesc: 'OpenID 获取失败，请稍后重试',
        avatarUrl: (userInfo && userInfo.avatarUrl) || '',
        identityText: '时雨学子',
        badgeText: '拾雨人',
        isAdminUser: false,
        collectCount: 0,
        shareCount: 0,
        viewCount: 0,
        uploadCount: 0,
        collectedMaterials: [],
        downloadedMaterials: [],
        uploadedMaterials: [],
      })
      return
    }

    const isAdminUser = openid === ADMIN_OPENID
    const identityText = isAdminUser ? 'TimelyRain (官方管理员)' : '时雨学子'
    const badgeText = isAdminUser ? '力学先行者' : '拾雨人'
    const userName = isAdminUser ? 'TimelyRain (官方管理员)' : (((userInfo && userInfo.nickName) || '时雨学子'))
    const userDesc = isAdminUser ? '服务湖大，共享知识' : '服务湖大，共享知识'

    wx.setStorageSync(PROFILE_IDENTITY_CACHE_KEY, {
      userName,
      userDesc,
      avatarUrl: (userInfo && userInfo.avatarUrl) || '',
      identityText,
      badgeText,
      isAdminUser,
      openid,
      updateTime: Date.now(),
    })

    this.applyPageData({
      userName,
      userDesc,
      avatarUrl: (userInfo && userInfo.avatarUrl) || '',
      identityText,
      badgeText,
      isAdminUser,
    })

    // 只要拿到 openid，就应拉取统计数据，不依赖 userInfo 是否存在。
    await this.loadUserData(openid)
  },

  async loadUserData(openid: string) {
    const db = wx.cloud.database()
    const app = getApp<IAppOption>()
    const _ = db.command

    try {
      // 1. 统计上传数（使用 count）
      const uploadCountRes = await db.collection('study_files')
        .where({
          isDeleted: false,
          author: _.in([openid, String(openid || '').trim()])
        })
        .count()

      let uploadCount = uploadCountRes && uploadCountRes.total ? uploadCountRes.total : 0

      // 兜底：兼容旧数据未写 author、仅依赖 _openid 的情况。
      if (uploadCount === 0) {
        try {
          const uploadFallbackRes = await db.collection('study_files')
            .where({ _openid: openid, isDeleted: false })
            .count()
          uploadCount = uploadFallbackRes && uploadFallbackRes.total ? uploadFallbackRes.total : 0
        } catch (uploadFallbackErr) {
          console.log('uploadCount _openid 兜底查询失败', uploadFallbackErr)
        }
      }

      // 2. 统计收藏数（若 user_favorites 存在）
      let collectCount = 0
      try {
        const favRes = await db.collection('user_favorites')
          .where({ userOpenid: openid })
          .count()
        collectCount = favRes && favRes.total ? favRes.total : 0
      } catch (favErr: any) {
        // user_favorites 可能不存在，fallback 到本地存储
        console.log('user_favorites 不存在或查询失败，使用本地收藏数', favErr)
        collectCount = app.globalData.userCollected && app.globalData.userCollected.length ? app.globalData.userCollected.length : 0
      }

      this.applyPageData({
        collectCount,
        shareCount: uploadCount,
        viewCount: 0, // 可以后续实现浏览统计
        uploadCount,
        uploadedMaterials: [], // 不再本地缓存完整列表，需要时跳转到 detail?type=myUpload
      })
    } catch (err) {
      console.error('加载用户数据失败', err)
      wx.showToast({ title: '加载数据失败', icon: 'error' })
    }
  },

  onMenuTap(e: any) {
    const key = e.currentTarget.dataset.key

    switch (key) {
      case 'collected':
        this.applyPageData({ showCollected: !this.data.showCollected })
        break
      case 'downloaded':
        this.applyPageData({ showDownloaded: !this.data.showDownloaded })
        break
      case 'settings':
        wx.showToast({ title: '设置功能敬待开放', icon: 'none' })
        break
      case 'about':
        wx.showModal({
          title: '关于时雨学库',
          content: '时雨学库，服务湖大，打造可信赖的学习资源共享平台。\n\n我们相信知识应当自由流动，让每一次整理都能帮助后来者。',
          showCancel: false
        })
        break
      case 'feedback':
        wx.showModal({
          title: '反馈通道',
          content: '欢迎向我们反馈问题与建议。\n\n联系方式：TimelyRain 团队\n邮箱：timelyrain@hnu.edu.cn',
          confirmText: '我知道了',
          showCancel: false
        })
        break
    }
  },

  async navToMyUpload() {
    const openid = await this.ensureOpenid()
    wx.setStorageSync('detailUploadListType', 'myUpload')
    wx.setStorageSync('detailUploadOpenid', openid || '')

    const openidQuery = openid ? `&openid=${encodeURIComponent(openid)}` : ''
    wx.navigateTo({
      url: `/pages/detail/detail?type=myUpload${openidQuery}`,
      fail: () => {
        // detail 是 tabBar 页面，navigateTo 失败时降级为 switchTab。
        wx.switchTab({
          url: '/pages/detail/detail',
          fail: (err) => {
            console.error('我的上传页面跳转失败', err)
            wx.showToast({ title: '页面跳转失败', icon: 'error' })
          }
        })
      }
    })
  },

  onUploadNew() {
    wx.navigateTo({ url: '/pages/index/index' })
  },

  onMaterialTap(e: any) {
    const materialId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/material/material?id=${materialId}`,
    })
  },

  onClearCollected() {
    const app = getApp<IAppOption>()
    app.globalData.userCollected = []
    wx.setStorageSync('userCollected', [])
    this.applyPageData({
      collectCount: 0,
      collectedMaterials: [],
    })
    wx.showToast({ title: '已清空收藏', icon: 'success' })
  },

  onClearDownloaded() {
    const app = getApp<IAppOption>()
    app.globalData.userDownloaded = []
    wx.setStorageSync('userDownloaded', [])
    this.applyPageData({
      downloadedMaterials: [],
    })
    wx.showToast({ title: '已清空下载记录', icon: 'success' })
  },

  onLogout() {
    wx.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('userInfo')
          const app = getApp<IAppOption>()
          app.globalData.userInfo = undefined
          app.globalData.openid = null
          app.globalData.isAdmin = false
          wx.removeStorageSync(PROFILE_IDENTITY_CACHE_KEY)
          this.initUserData()
          wx.showToast({ title: '已退出登录', icon: 'success' })
        }
      }
    })
  },
})
