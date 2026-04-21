// pages/index/index.ts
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

// 确保模块作用域
export {}

Page({
  data: {
    categories: [] as any[],
    materials: [] as any[],
    filteredMaterials: [] as any[],
    list: [] as any[],
    featuredList: [] as any[],
    selectedCategory: '',
    isAdmin: false,
    pendingReviewCount: 0,
    showAdminEntry: false,
    isLoading: true,
    showUploadModal: false,
    uploadTitle: '',
    uploadNickname: '',
    uploadCategoryIndex: 0,
    uploadFileID: '',
    uploadProcessing: false,
    isEditMode: false,
    editMaterialId: '',
    searchKeyword: '',
    skeletonRows: [1, 2, 3],
    
    /* 新UI所需数据字段 */
    username: '学习者',
    dateList: [
      { id: '1', day: '21', week: '周一' },
      { id: '2', day: '22', week: '周二' },
      { id: '3', day: '23', week: '周三' },
      { id: '4', day: '24', week: '周四' },
      { id: '5', day: '25', week: '周五' },
      { id: '6', day: '26', week: '周六' },
      { id: '7', day: '27', week: '周日' }
    ],
    selectedDate: '1',
    dailyTip: '今日推荐：完成至少30分钟深度学习，保持知识连贯性',
    progress: 65,
    taskList: [
      { id: '1', name: '数据结构与算法', desc: '完成二叉树章节练习', color: 'var(--color-accent-blue)', completed: false },
      { id: '2', name: '英语六级词汇', desc: '记忆50个新单词', color: 'var(--color-accent-purple)', completed: true },
      { id: '3', name: '前端框架学习', desc: 'React Hooks实战', color: 'var(--color-accent-yellow)', completed: false },
      { id: '4', name: '项目文档整理', desc: '完善项目README', color: 'var(--color-primary)', completed: false },
      { id: '5', name: '周报总结', desc: '撰写本周学习总结', color: 'var(--color-accent-blue)', completed: true }
    ]
  },

  async onLoad(options: { editId?: string }) {
    this.setData({ isLoading: true })
    const app = getApp() as any

    // 全局初始化完成后再继续加载页面
    try {
      await app.globalData.initPromise
      console.log('onLoad: initPromise 完成')
    } catch (err) {
      console.error('onLoad: initPromise 失败', err)
      wx.showToast({ title: '初始化失败，请刷新', icon: 'error' })
    }

    const categories = (app.globalData && app.globalData.categories) ? app.globalData.categories : []
    this.setData({
      isAdmin: !!(app.globalData && app.globalData.isAdmin),
      categories,
    })

    if (this.data.isAdmin) {
      await this.loadPendingReviewCount()
    }

    if (!categories.length) {
      await this.loadCategoriesFromCloud()
    }

    // 检查是否为编辑模式
    if (options.editId) {
      this.setData({ isEditMode: true, editMaterialId: options.editId })
      await this.loadMaterialForEdit(options.editId)
    } else {
      await this.refreshMaterials()
    }

    this.setData({ isLoading: false })
  },

  async loadMaterialForEdit(materialId: string) {
    this.setData({ isLoading: true })
    const db = wx.cloud.database()
    const app = getApp() as any
    const currentUserOpenid = (app.globalData && app.globalData.openid) ? app.globalData.openid : ''
    const isAdmin = !!(app.globalData && app.globalData.isAdmin)

    try {
      const res = await db.collection('study_files').doc(materialId).get()
      const material = res.data

      if (material) {
        // 检查编辑权限
        const materialUploaderOpenid = String((material._openid || material.author) || '')
        const isAuthor = materialUploaderOpenid === currentUserOpenid
        const isPending = material.isApproved === 0
        const canEdit = isAdmin || (isAuthor && isPending)

        if (!canEdit) {
          wx.showToast({ title: '无编辑权限', icon: 'error' })
          wx.navigateBack()
          return
        }

        // 找到分类索引
        const categories: any[] = this.data.categories || []
        const categoryIndex = categories.findIndex(cat => cat._id === material.categoryId) || 0

        this.setData({
          showUploadModal: true,
          uploadTitle: material.title,
          uploadNickname: material.nickname || '',
          uploadCategoryIndex: categoryIndex,
          uploadFileID: material.filePath, // 保留原文件
          isLoading: false
        })
      } else {
        wx.showToast({ title: '资料不存在', icon: 'error' })
        wx.navigateBack()
      }
    } catch (err) {
      console.error('加载编辑资料失败', err)
      this.setData({ isLoading: false })
      wx.showToast({ title: '加载失败', icon: 'error' })
      wx.navigateBack()
    }
  },

  onShow() {
    this.refreshMaterials()
    // 进入页面时重新拉取分类确保数据最新
    this.loadCategoriesFromCloud()
    if (this.data.isAdmin) {
      this.loadPendingReviewCount()
    }
  },

  async loadPendingReviewCount() {
    try {
      const db = wx.cloud.database()
      const res = await db.collection('study_files')
        .where({
          isDeleted: false,
          isApproved: 0
        })
        .count()
      const total = res && res.total ? Number(res.total) : 0
      this.setData({ pendingReviewCount: total })
    } catch (err) {
      console.error('loadPendingReviewCount fail', err)
      this.setData({ pendingReviewCount: 0 })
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
      await this.refreshMaterials()
      await this.loadCategoriesFromCloud()
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  async loadCategoriesFromCloud() {
    const app = getApp() as any
    const db = wx.cloud.database()
    try {
      const res = await db.collection('categories').get()
      const categories = res.data || []
      console.log('loadCategoriesFromCloud success', categories)
      this.setData({ categories })
      app.globalData.categories = categories
      if (categories.length === 0) {
        wx.showToast({ title: '分类列表为空，请稍后重试', icon: 'none' })
      }
    } catch (err) {
      console.error('loadCategoriesFromCloud fail', err)
      wx.showToast({ title: '获取分类失败，请检查网络', icon: 'error' })
      this.setData({ categories: [] })
      // 也去尝试调用云函数获取（作为备选）
      this.loadCategoriesFromCloudfunc()
    }
  },

  async loadCategoriesFromCloudfunc() {
    try {
      const res: any = await wx.cloud.callFunction({ name: 'getCategoryList' })
      console.log('getCategoryList cloud func result', res)
      if (res.result && res.result.success) {
        const categories = res.result.data || []
        this.setData({ categories })
        const app = getApp() as any
        app.globalData.categories = categories
        return
      }
      const errMsg = (res.result && res.result.errMsg) ? res.result.errMsg : 'getCategoryList 返回失败'
      throw new Error(errMsg)
    } catch (err) {
      console.error('getCategoryList 云函数获取失败', err)
      wx.showToast({ title: '云函数分类获取失败', icon: 'error' })
    }
  },
  async refreshMaterials() {
    this.setData({ isLoading: true });
    try {
      const db = wx.cloud.database()
      const keyword = this.data.searchKeyword ? String(this.data.searchKeyword).trim() : ''
      const query: any = { isDeleted: false }
      if (keyword) {
        query.title = db.RegExp({
          regexp: keyword,
          options: 'i'
        })
      }

      const queryRes = await db.collection('study_files')
        .where(query)
        .orderBy('createTime', 'desc')
        .get()

      const app = getApp() as any
      const approved = (item: any) => item.isDeleted === false && (item.isApproved === 1 || item.isApproved === '1' || item.isApproved === true)
      const currentUserOpenid = String((app.globalData && app.globalData.openid) ? app.globalData.openid : '')
      const allMaterials = (queryRes.data || []).filter(approved).map((item: any) => ({
        ...item,
        authorDisplayName: getAuthorDisplayName(item, currentUserOpenid)
      }))
      app.globalData.materials = allMaterials

      console.log('refreshMaterials query_condition', query, 'result_count', allMaterials.length)

      this.setData({
        materials: allMaterials as any[],
        filteredMaterials: allMaterials as any[],
        list: allMaterials as any[],
        featuredList: allMaterials.slice(0, 6) as any[],
        selectedCategory: '',
        isLoading: false,
      });
    } catch (err) {
      console.error('加载已审核资料错误', err);
      this.setData({ isLoading: false });
      wx.showToast({ title: '资料加载失败', icon: 'error' });
    }
  },

  onCategoryTap(e: any) {
    const categoryId = e.currentTarget.dataset.id
    const targetCategoryId = categoryId === 'all' ? 'all' : String(categoryId || '')
    wx.setStorageSync('detailCategoryId', targetCategoryId)
    wx.switchTab({
      url: '/pages/detail/detail',
      fail: (err) => {
        console.error('首页分类跳转失败', err, 'categoryId=', targetCategoryId)
        wx.showToast({ title: '页面跳转失败', icon: 'error' })
      },
    })
  },

  onMaterialTap(e: any) {
    const materialId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/material/material?id=${materialId}`,
      fail: () => {
        wx.showToast({ title: '页面跳转失败', icon: 'error' })
      },
    })
  },

  onViewMore() {
    wx.showToast({ title: '更多功能敬待开放', icon: 'none' })
  },

  onAdminHeaderLongPress() {
    if (!this.data.isAdmin) {
      return
    }
    const nextShow = !this.data.showAdminEntry
    this.setData({ showAdminEntry: nextShow })
    wx.showToast({ title: nextShow ? '管理入口已显示' : '管理入口已隐藏', icon: 'none' })
  },

  onSearchInput(e: any) {
    this.setData({ searchKeyword: e.detail.value })
  },

  onSearch() {
    this.refreshMaterials().catch((err) => {
      console.error('搜索失败', err)
      wx.showToast({ title: '搜索失败', icon: 'error' })
    })
  },

  openUploadModal() {
    // 打开上传窗口时同步加载分类，确保 picker 有数据
    this.loadCategoriesFromCloud()
    this.setData({ showUploadModal: true, uploadTitle: '', uploadNickname: '', uploadCategoryIndex: 0, uploadFileID: '' })
  },

  closeUploadModal() {
    this.setData({
      showUploadModal: false,
      uploadProcessing: false,
      isEditMode: false,
      editMaterialId: '',
      uploadTitle: '',
      uploadNickname: '',
      uploadCategoryIndex: 0,
      uploadFileID: ''
    })
  },

  onUploadTitleInput(e: any) {
    this.setData({ uploadTitle: e.detail.value })
  },

  onUploadNicknameInput(e: any) {
    this.setData({ uploadNickname: e.detail.value })
  },

  onUploadCategoryChange(e: any) {
    const index = Number(e.detail.value)
    console.log('onUploadCategoryChange index=', index, 'categories=', this.data.categories)
    if (index < 0 || index >= (this.data.categories || []).length) {
      console.warn('onUploadCategoryChange invalid index', index)
      this.setData({ uploadCategoryIndex: 0 })
      return
    }
    this.setData({ uploadCategoryIndex: index })
  },

  async chooseUploadFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: (res) => {
        if (res.tempFiles.length > 0) {
          const file = res.tempFiles[0]
          const allowedTypes = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png']
          const fileExtRaw = file.name.split('.').pop()
          const fileExt = fileExtRaw ? fileExtRaw.toLowerCase() : ''
          if (!allowedTypes.includes(fileExt || '')) {
            wx.showToast({ title: '仅支持PDF、Word、Excel、图片格式', icon: 'none' })
            return
          }
          if (file.size > 100 * 1024 * 1024) {
            wx.showToast({ title: '文件大小不能超过100MB', icon: 'none' })
            return
          }
          this.setData({ uploadFileID: file.path })
        }
      },
      fail: (err: any) => {
        if (err.errMsg !== 'chooseMessageFile:fail cancel') {
          console.error('选文件失败', err)
          wx.showToast({ title: '选文件失败', icon: 'error' })
        }
      }
    })
  },

  async confirmUpload() {
    const title = (this.data.uploadTitle || '').trim()
    const catIndex = this.data.uploadCategoryIndex
    const categories: any[] = this.data.categories || []
    const categoryItem = categories[catIndex]
    const categoryId = categoryItem ? categoryItem._id : ''
    const localPath = this.data.uploadFileID
    const nickname = String(this.data.uploadNickname || '').trim()
    const isEditMode = this.data.isEditMode
    const editMaterialId = this.data.editMaterialId

    console.log('confirmUpload', { title, nickname, catIndex, categoryItem, categoryId, localPath, isEditMode, editMaterialId })

    if (!title) {
      wx.showToast({ title: '请输入标题', icon: 'none' }); return
    }
    if (!categoryId) {
      wx.showToast({ title: '请选择分类', icon: 'none' }); return
    }
    if (!localPath) {
      wx.showToast({ title: '请先选择文件', icon: 'none' }); return
    }

    this.setData({ uploadProcessing: true })
    wx.showLoading({ title: '正在上传...', mask: true })

    const getErrorText = (err: any) => {
      const errCode = err && (err.errCode !== undefined ? err.errCode : err.code)
      const errMsg = err && (err.errMsg || err.message)
      return `${errCode !== undefined ? `errCode: ${errCode}` : 'errCode: unknown'}${errMsg ? ` | ${String(errMsg)}` : ''}`
    }

    const getSuffix = (path: string) => {
      const match = String(path || '').match(/\.([a-zA-Z0-9]+)$/)
      return match && match[1] ? `.${match[1].toLowerCase()}` : '.pdf'
    }

    const normalizeTitle = (raw: string) => {
      const trimmed = String(raw || '').trim()
      const noExt = trimmed.replace(/\.[a-zA-Z0-9]{1,8}$/g, '')
      const asciiSafe = noExt
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[-_]+|[-_]+$/g, '')
      return asciiSafe || `file-${Date.now()}`
    }

    const normalizeDbTitle = (raw: string, fallback: string) => {
      const cleaned = String(raw || '')
        .replace(/[\r\n\t]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      return cleaned || fallback
    }

    const getLocalFileSize = async (path: string) => {
      const local = String(path || '').trim()
      if (!local || /^cloud:/.test(local) || /^https?:\/\//.test(local)) {
        return 0
      }
      try {
        const info: any = await new Promise((resolve, reject) => {
          wx.getFileInfo({
            filePath: local,
            success: resolve,
            fail: reject,
          })
        })
        return Number(info && info.size ? info.size : 0)
      } catch (err) {
        console.warn('获取本地文件大小失败', err)
        return 0
      }
    }

    try {
      const app = getApp() as any
      if (app.globalData && app.globalData.initPromise) {
        await app.globalData.initPromise
      }
      if (!(app.globalData && app.globalData.cloudReady)) {
        throw { errCode: -2, errMsg: '云环境未就绪，请稍后重试' }
      }

      const openid = (app.globalData && app.globalData.openid) ? app.globalData.openid : ''
      if (!openid) {
        throw { errCode: -3, errMsg: '未获取到用户身份，请重新进入页面' }
      }
      const db = wx.cloud.database()

      // 第一步：上传文件到云存储
      const safeTitle = normalizeTitle(title)
      const dbTitle = normalizeDbTitle(title, safeTitle)
      const suffix = getSuffix(localPath)
      const cloudPath = `materials/${Date.now()}-${safeTitle}${suffix}`
      const fileSize = await getLocalFileSize(localPath)
      let fileID = ''

      if (/^cloud:/.test(String(localPath))) {
        fileID = String(localPath).trim()
        console.log('上传步骤1: 使用已存在云文件', { fileID })
      } else {
        console.log('上传步骤1: 开始云存储上传', { localPath, cloudPath })
        try {
          const uploadRes = await wx.cloud.uploadFile({ filePath: localPath, cloudPath }) as any
          fileID = uploadRes && uploadRes.fileID ? String(uploadRes.fileID).trim() : ''
        } catch (err) {
          console.error('云存储上传失败', err)
          throw err
        }
      }

      // 第二步：校验 fileID
      if (!fileID) {
        console.error('上传步骤2失败：fileID 为空', { localPath, cloudPath })
        throw { errCode: -4, errMsg: '上传返回 fileID 为空' }
      }
      console.log('上传步骤2: fileID 获取成功', { fileID })

      // 第三步：写入数据库
      if (isEditMode && editMaterialId) {
        try {
          const updateData: any = {
            title: dbTitle,
            nickname,
            categoryId,
            filePath: fileID,
            isApproved: 0
          }
          if (fileSize > 0) {
            updateData.fileSize = fileSize
          }
          await db.collection('study_files').doc(editMaterialId).update({
            data: updateData
          })
        } catch (err) {
          console.error('数据库写入失败', err)
          throw err
        }
        wx.showToast({ title: '编辑成功，等待管理员审核', icon: 'success' })
      } else {
        try {
          await db.collection('study_files').add({
            data: {
              title: dbTitle,
              categoryId,
              filePath: fileID,
              fileSize,
              downloadCount: 0,
              author: openid,
              nickname,
              isApproved: 1,
              isDeleted: false,
              createTime: db.serverDate()
            }
          })
          console.log('上传步骤3: 数据库写入成功', { title: dbTitle, categoryId, fileID, author: openid, nickname })
        } catch (err) {
          console.error('数据库写入失败', err)
          throw err
        }
        wx.showToast({ title: '上传成功，已自动审核通过', icon: 'success' })
      }

      this.closeUploadModal()
      this.setData({ isEditMode: false, editMaterialId: '' })
      this.refreshMaterials()
    } catch (err) {
      console.error('操作失败', err)
      wx.showModal({
        title: isEditMode ? '编辑失败' : '上传失败',
        content: getErrorText(err),
        showCancel: false
      })
    } finally {
      wx.hideLoading()
      this.setData({ uploadProcessing: false })
    }
  },

  async onDownload(e: any) {
    const item = e.currentTarget.dataset.item
    const fileID = item && item.filePath ? item.filePath : ''
    const title = item && item.title ? item.title : '未命名文件'

    if (!item || !fileID || !String(fileID).trim()) {
      console.error('下载失败：filePath 为空', item)
      wx.showToast({ title: '文件地址错误', icon: 'error' })
      return
    }

    const app = getApp() as any
    if (app.globalData && app.globalData.initPromise) {
      await app.globalData.initPromise
    }

    console.log('开始下载资料：' + title)
    console.log('文件云路径：' + fileID)

    const normalizedFileID = String(fileID).trim()

    const safeName = (name: string) => {
      const invalid = /[\\/:*?"<>|]/g
      let result = String(name || '未命名文件').trim().replace(invalid, '_')
      if (result.length > 64) result = result.slice(0, 64)
      return result
    }

    const getFileExt = (sourcePath: string, defaultTitle: string) => {
      const regex = /\.([\w]+)(\?.*)?$/
      const match = String(sourcePath).match(regex)
      if (match && match[1]) return '.' + match[1]
      const titleMatch = String(defaultTitle).match(regex)
      if (titleMatch && titleMatch[1]) return '.' + titleMatch[1]
      return '.pdf'
    }

    const fileExt = getFileExt(normalizedFileID, title)
    const targetPath = `${wx.env.USER_DATA_PATH}/${safeName(title)}${fileExt}`

    wx.showLoading({ title: '下载中...' })

    const writeFile = (sourcePath: string) => {
      return new Promise<string>((resolve, reject) => {
        const fs = wx.getFileSystemManager()
        fs.saveFile({
          tempFilePath: sourcePath,
          filePath: targetPath,
          success: () => resolve(targetPath),
          fail: (err) => reject(err)
        })
      })
    }

    const openDocument = (localPath: string) => {
      return new Promise<void>((resolve, reject) => {
        wx.openDocument({
          filePath: localPath,
          success: () => {
            wx.showToast({ title: '下载成功，请预览', icon: 'success' })
            resolve()
          },
          fail: (err) => {
            console.error('打开文件失败', err)
            wx.showToast({ title: '打开失败', icon: 'error' })
            reject(err)
          }
        })
      })
    }

    const downloadByFileID = (cloudFileID: string) => {
      return new Promise<string>((resolve, reject) => {
        wx.cloud.downloadFile({
          fileID: cloudFileID,
          success: (res: any) => {
            if (res.tempFilePath) {
              resolve(res.tempFilePath)
            } else {
              reject({ errCode: -1, errMsg: 'cloud downloadFile 返回空 tempFilePath' })
            }
          },
          fail: (err) => reject(err)
        })
      })
    }

    const downloadToTemp = (url: string) => {
      return new Promise<string>((resolve, reject) => {
        wx.downloadFile({
          url,
          success: (res: any) => {
            if (res.statusCode === 200 && res.tempFilePath) resolve(res.tempFilePath)
            else reject({ errCode: res.statusCode || -1, errMsg: 'downloadFile 返回异常' })
          },
          fail: (err) => reject(err)
        })
      })
    }

    try {
      const db = wx.cloud.database()
      const _ = db.command

      const increaseDownloadCount = async () => {
        const materialId = String((item && item._id) || '')
        if (!materialId) return
        await db.collection('study_files').doc(materialId).update({
          data: {
            downloadCount: _.inc(1)
          }
        })
      }

      let localTempPath = ''

      if (/^cloud:/.test(normalizedFileID)) {
        localTempPath = await downloadByFileID(normalizedFileID)
      } else if (/^https?:\/\//.test(normalizedFileID)) {
        localTempPath = await downloadToTemp(normalizedFileID)
      } else {
        localTempPath = normalizedFileID
      }

      const savePath = await writeFile(localTempPath)

      try {
        await increaseDownloadCount()
      } catch (countErr) {
        console.error('index downloadCount 自增失败', countErr)
      }

      wx.hideLoading()
      await openDocument(savePath)
    } catch (err: any) {
      wx.hideLoading()
      console.error('下载/预览失败', normalizedFileID, err)
      const errCode = err && err.errCode ? err.errCode : 0
      const message = errCode === -403003 ? '文件链接失效，请联系管理员' : '下载失败，请重试'
      wx.showToast({ title: message, icon: 'error' })
    }
  },

  goAdminPage() {
    wx.navigateTo({ url: '/pages/admin/admin' })
  },

  navToAI() {
    console.log('准备跳转AI页面')
    wx.showLoading({ title: '跳转中...', mask: true })
    wx.navigateTo({
      url: '/pages/ai/ai',
      fail: (err) => {
        console.error('跳转 AI 页面失败', err)
        wx.showToast({ title: '跳转失败', icon: 'error' })
      },
      complete: (res) => {
        console.log('AI 页面跳转完成', res)
        wx.hideLoading()
      },
    })
  }
})
