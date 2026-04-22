const CLOUD_ENV = 'cloud1-7gc2j4i437be05d2'

// 检查云环境是否可用，读写规则是否有权限问题。
async function checkCloudInit(app: any) {
  if (!wx.cloud) {
    console.warn('wx.cloud 未初始化')
    app.globalData.cloudReady = false
    return
  }

  const db = wx.cloud.database()
  try {
    const testRes = await db.collection('study_files').limit(1).get()
    console.log('checkCloudInit: study_files 访问成功, count=', (testRes.data||[]).length)
    app.globalData.cloudReady = true
  } catch (err: any) {
    console.error('checkCloudInit fail', err)
    app.globalData.cloudReady = false
    // 不抛出异常，仅记录日志，允许应用继续启动
  }
}

async function initCategories(app: any) {
  const db = wx.cloud.database()
  const fixedCategories = [
    { _id: 'english', name: '大英', iconClass: '' },
    { _id: 'history', name: '近代史纲要', iconClass: '' },
    { _id: 'math_a1', name: '高数A1', iconClass: '' },
    { _id: 'c_language', name: '计概A/C语言', iconClass: '' },
    { _id: 'cet', name: '四六级', iconClass: '' },
    { _id: 'eng_comp', name: '大英赛', iconClass: '' }
  ]

  // 先尝试 categories，再尝试 category
  const collNames = ['categories', 'category']
  let loadedCategories: any[] = []
  let loadedCollectionName = 'categories'

  for (const name of collNames) {
    try {
      const res = await db.collection(name).get()
      if (res.data && res.data.length > 0) {
        loadedCategories = res.data
        loadedCollectionName = name
        console.log(`initCategories: 从 ${name} 获取分类成功, count=`, loadedCategories.length)
        break
      }
    } catch (err: any) {
      if (err.errCode === -502005) {
        console.warn(`${name} 集合不存在: ${err.errMsg}`)
        continue
      }
      console.error(`initCategories 获取 ${name} 失败`, err)
      continue
    }
  }

  if (loadedCategories.length === 0) {
    // 新建 categories（如果无）并写入默认
    try {
      for (const category of fixedCategories) {
        await db.collection('categories').add({ data: category })
      }
      loadedCategories = fixedCategories
      console.log('initCategories: 已写入默认固定分类')
    } catch (err) {
      console.error('initCategories 写入默认分类失败', err)
      loadedCategories = fixedCategories
    }
  }

  loadedCategories = (loadedCategories || []).map((item: any) => ({
    ...item,
    iconClass: item && item.iconClass ? String(item.iconClass) : ''
  }))

  // 回写缺失 iconClass 的分类，确保集合结构预留该字段。
  try {
    const patchTasks = loadedCategories
      .filter((item: any) => item && item._id && !item.iconClass)
      .map((item: any) => db.collection(loadedCollectionName).doc(item._id).update({ data: { iconClass: '' } }))
    if (patchTasks.length > 0) {
      await Promise.all(patchTasks)
      console.log(`initCategories: 已回写 ${patchTasks.length} 条 iconClass 默认值`)
    }
  } catch (err) {
    console.warn('initCategories: 回写 iconClass 默认值失败', err)
  }

  app.globalData.categories = loadedCategories
  console.log('initCategories loadedCategories:', JSON.stringify(loadedCategories))
}

async function loadMaterials(app: any) {
  const db = wx.cloud.database()

  try {
    const res = await db.collection('study_files')
      .where({ isDeleted: false })
      .orderBy('createTime', 'desc')
      .get()

    const filterApproved = (item: any) => {
      const approved = item.isApproved
      return approved === 1 || approved === '1' || approved === true
    }

    const materials = (res.data || []).filter((item: any) => filterApproved(item))
    app.globalData.materials = materials
    console.log('loadMaterials: 已加载 materials count=', materials.length)
    console.log('loadMaterials sample:', materials.map((r: any) => ({ _id: r._id, categoryId: r.categoryId, isApproved: r.isApproved, isDeleted: r.isDeleted })))
  } catch (err: any) {
    console.error('loadMaterials fail', err)
    // 不抛出异常，仅记录日志，允许应用继续启动
    app.globalData.materials = []
  }
}

async function fetchOpenid(app: any) {
  return new Promise<void>((resolve, reject) => {
    wx.cloud.callFunction({
      name: 'getOpenid',
      success: (res: any) => {
        const openid = (res.result && res.result.openid) ? res.result.openid : ''
        app.globalData.openid = openid
        const ADMIN_OPENIDS = ['omH9X12oHtefZD4BMPZfHhN8ORgU']
        app.globalData.isAdmin = ADMIN_OPENIDS.includes(openid)
        console.log('fetchOpenid success, openid=', openid, 'isAdmin=', app.globalData.isAdmin)
        resolve()
      },
      fail: (err) => {
        console.error('fetchOpenid fail', err)
        reject(err)
      }
    })
  })
}

App<IAppOption>({
  globalData: {
    userInfo: undefined,
    openid: null,
    isAdmin: false,
    userCollected: [],
    userDownloaded: [],
    userUploaded: [],
    categories: [],
    materials: [],
    cloudReady: false,
    initPromise: Promise.resolve()
  },

  async onLaunch() {
    console.log('App launched')
    try {
      if (!wx.cloud) {
        throw new Error('当前基础库不支持云开发能力')
      }

      // 先初始化云环境，再进入后续异步初始化流程
      wx.cloud.init({ env: CLOUD_ENV })
      this.globalData.cloudReady = true
    } catch (err) {
      console.error('云环境初始化失败', err)
      this.globalData.cloudReady = false
      return
    }

    this.globalData.initPromise = (async () => {
      try {
        await checkCloudInit(this)
      } catch (err) {
        console.error('checkCloudInit failed', err)
      }

      try {
        await fetchOpenid(this)
      } catch (err) {
        console.error('fetchOpenid failed', err)
      }

      try {
        await initCategories(this)
      } catch (err) {
        console.error('initCategories failed', err)
      }

      try {
        await loadMaterials(this)
      } catch (err) {
        console.error('loadMaterials failed', err)
      }

      console.log('App init: all done')
    })()

    const collected = wx.getStorageSync('userCollected') || []
    const downloaded = wx.getStorageSync('userDownloaded') || []
    const uploaded = wx.getStorageSync('userUploaded') || []
    this.globalData.userCollected = collected
    this.globalData.userDownloaded = downloaded
    this.globalData.userUploaded = uploaded
  }
})