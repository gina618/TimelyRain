// pages/detail/detail.ts

interface PageData {
  categoryId: string
  materials: any[]
  isLoading: boolean
  hasMore: boolean
  page: number
  uploadListType: string
  uploadOpenid: string
  sortType: string
  formatFilter: string
  searchKeyword: string
  pageSize: number
}

const ADMIN_OPENID = 'omH9X12oHtefZD4BMPZfHhN8ORgU'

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

function getFileType(item: any) {
  const rawPath = String((item && (item.filePath || item.title)) || '').toLowerCase()
  if (/\.(pdf)(\?|$)/i.test(rawPath)) return 'pdf'
  if (/\.(doc|docx)(\?|$)/i.test(rawPath)) return 'word'
  if (/\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(rawPath)) return 'image'
  return 'other'
}

function formatCreateTime(value: any) {
  if (!value) return '未知时间'
  let date: Date | null = null
  if (value instanceof Date) {
    date = value
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value)
  } else if (typeof value === 'object' && typeof value.toDate === 'function') {
    date = value.toDate()
  }
  if (!date || Number.isNaN(date.getTime())) return '未知时间'
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatFileSize(size: any) {
  const num = Number(size)
  if (!Number.isFinite(num) || num <= 0) return '大小未知'
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`
  return `${(num / (1024 * 1024)).toFixed(1)} MB`
}

Page({
  data: {
    categoryId: '',
    materials: [] as any[],
    isLoading: true,
    hasMore: true,
    page: 1,
    skipNextShowLoad: false,
    uploadListType: '', // 'myUpload' 表示仅显示当前用户的上传
    uploadOpenid: '',
    sortType: 'createTime', // createTime | downloadCount
    formatFilter: 'all', // all | pdf | image | word
    searchKeyword: '',
    pageSize: 10,
  },

  onLoad(options: { categoryId?: string; type?: string; openid?: string }) {
    console.log('detail onLoad options =', options)
    // 优先使用 URL 参数，其次再从本地存储检查是否是"我的上传"模式
    const fromQueryType = options && options.type === 'myUpload' ? 'myUpload' : ''
    const storedUploadListType = wx.getStorageSync('detailUploadListType') || ''
    const uploadListType = fromQueryType || (storedUploadListType === 'myUpload' ? 'myUpload' : '')
    const queryOpenid = options && options.openid ? String(options.openid) : ''
    const storedUploadOpenid = String(wx.getStorageSync('detailUploadOpenid') || '')
    const app = getApp() as any
    const globalOpenid = String((app.globalData && app.globalData.openid) ? app.globalData.openid : '')
    const uploadOpenid = queryOpenid || storedUploadOpenid || globalOpenid
    this.setData({ uploadListType, uploadOpenid })
    
    // 不是我的上传时，清除存储的类型（防稫残留）
    if (uploadListType !== 'myUpload') {
      wx.removeStorageSync('detailUploadListType')
      wx.removeStorageSync('detailUploadOpenid')
    } else {
      // 动态改导航栏标题
      wx.setNavigationBarTitle({ title: '我的分享记录' })
    }
    
    this.applyCategoryAndLoad(options.categoryId, true)
  },

  onShow() {
    // 每次出现时检查是否需要切换 myUpload 模式
    const storedUploadListType = wx.getStorageSync('detailUploadListType') || ''
    const storedUploadOpenid = String(wx.getStorageSync('detailUploadOpenid') || '')
    const app = getApp() as any
    const globalOpenid = String((app.globalData && app.globalData.openid) ? app.globalData.openid : '')
    const uploadOpenid = storedUploadOpenid || globalOpenid
    const currentUploadListType = storedUploadListType === 'myUpload' ? 'myUpload' : ''
    if (currentUploadListType !== this.data.uploadListType || uploadOpenid !== this.data.uploadOpenid) {
      this.setData({ uploadListType: currentUploadListType, uploadOpenid })
      if (currentUploadListType === 'myUpload') {
        wx.setNavigationBarTitle({ title: '我的分享记录' })
      } else {
        wx.setNavigationBarTitle({ title: '分类资料' })
      }
    }
    
    if (this.data.skipNextShowLoad) {
      this.setData({ skipNextShowLoad: false })
      return
    }
    this.applyCategoryAndLoad()
  },

  applyCategoryAndLoad(categoryId?: string, fromInitialLoad = false) {
    const storedCategoryId = wx.getStorageSync('detailCategoryId') || ''
    const nextCategoryId = categoryId || storedCategoryId || this.data.categoryId || ''
    if (storedCategoryId) {
      wx.removeStorageSync('detailCategoryId')
    }
    this.setData({ categoryId: nextCategoryId })
    this.loadMaterials(true)
    if (fromInitialLoad) {
      this.setData({ skipNextShowLoad: true })
    }
  },

  async loadMaterials(isRefresh = false) {
    if (isRefresh) {
      this.setData({ page: 1, hasMore: true, isLoading: true })
    } else {
      if (!this.data.hasMore || this.data.isLoading) return
      this.setData({ isLoading: true })
    }

    try {
      const app = getApp() as any
      const db = wx.cloud.database()
      const currentUserOpenid = String((app.globalData && app.globalData.openid) ? app.globalData.openid : '')
      const isMyUpload = this.data.uploadListType === 'myUpload'
      const uploadOpenid = String(this.data.uploadOpenid || currentUserOpenid)

      const currentCategoryId = String(this.data.categoryId || '')
      const sortType = this.data.sortType === 'downloadCount' ? 'downloadCount' : 'createTime'
      const formatFilter = String(this.data.formatFilter || 'all')
      const keyword = String(this.data.searchKeyword || '').trim()
      const page = isRefresh ? 1 : this.data.page
      const pageSize = this.data.pageSize || 10
      const skip = (page - 1) * pageSize

      const whereData: any = {
        isDeleted: false,
      }

      if (isMyUpload) {
        whereData._openid = uploadOpenid
      } else {
        whereData.isApproved = db.command.in([1, '1', true])
      }

      if (!isMyUpload && currentCategoryId && currentCategoryId !== 'all') {
        whereData.categoryId = currentCategoryId
      }

      if (keyword) {
        const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        whereData.title = db.RegExp({
          regexp: escaped,
          options: 'i'
        })
      }

      if (formatFilter === 'pdf') {
        whereData.filePath = db.RegExp({ regexp: '\\.(pdf)(\\?|$)', options: 'i' })
      } else if (formatFilter === 'word') {
        whereData.filePath = db.RegExp({ regexp: '\\.(doc|docx)(\\?|$)', options: 'i' })
      } else if (formatFilter === 'image') {
        whereData.filePath = db.RegExp({ regexp: '\\.(jpg|jpeg|png|gif|webp)(\\?|$)', options: 'i' })
      }

      const queryRes = await db.collection('study_files')
        .where(whereData)
        .orderBy(sortType, 'desc')
        .skip(skip)
        .limit(pageSize)
        .get()

      const queried = queryRes.data || []
      const newMaterials = queried.map((item: any) => ({
        ...item,
        authorDisplayName: getAuthorDisplayName(item, currentUserOpenid),
        fileType: getFileType(item),
        fileSizeText: formatFileSize(item.fileSize),
        createTimeText: formatCreateTime(item.createTime),
        downloadCount: Number(item.downloadCount || 0),
        isHot: Number(item.downloadCount || 0) >= 50,
      }))

      const materials = isRefresh ? newMaterials : [...this.data.materials, ...newMaterials]

      this.setData({
        materials,
        isLoading: false,
        hasMore: newMaterials.length >= pageSize,
        page: page + 1
      })
    } catch (err) {
      console.error('加载资料失败', err)
      this.setData({ isLoading: false })
      wx.showToast({ title: '网络异常，请检查网络后重试', icon: 'error' })
    }
  },

  async onPullDownRefresh() {
    wx.vibrateShort({
      type: 'light',
      fail: () => {
        // 某些设备或系统设置可能不支持震动，忽略即可。
      }
    })

    try {
      await this.loadMaterials(true)
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  onReachBottom() {
    this.loadMaterials()
  },

  onSortTabTap(e: any) {
    const nextSortType = String(e.currentTarget.dataset.sort || 'createTime')
    if (nextSortType === this.data.sortType) return
    this.setData({ sortType: nextSortType })
    this.loadMaterials(true)
  },

  onFormatFilterTap(e: any) {
    const nextFormat = String(e.currentTarget.dataset.format || 'all')
    if (nextFormat === this.data.formatFilter) return
    this.setData({ formatFilter: nextFormat })
    this.loadMaterials(true)
  },

  onSearchInput(e: any) {
    this.setData({ searchKeyword: String(e.detail.value || '') })
  },

  onSearchConfirm() {
    this.loadMaterials(true)
  },

  onClearSearch() {
    this.setData({ searchKeyword: '' })
    this.loadMaterials(true)
  },

  onMaterialTap(e: any) {
    const item = e.currentTarget.dataset.item
    const id = item && item._id ? item._id : ''
    if (!item || !id) {
      console.error('详情页点击资料失败：item 为空', item)
      wx.showToast({ title: '资料参数错误', icon: 'error' })
      return
    }
    wx.setStorageSync('selectedMaterial', item)
    wx.navigateTo({
      url: `/pages/material/material?id=${id}`,
      fail: (err) => {
        console.error('详情页跳转资料失败', err)
        wx.showToast({ title: '页面跳转失败', icon: 'error' })
      }
    })
  },

  goUpload() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
