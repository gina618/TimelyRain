// pages/material/material.ts

interface PageData {
  material: any
  likes: number
  favorites: number
  views: number
  liked: boolean
  collected: boolean
  isLoading: boolean
  canEdit: boolean
  canDelete: boolean
  aiGuideLoading: boolean
}

const ADMIN_OPENID = 'omH9X12oHtefZD4BMPZfHhN8ORgU'

function getAuthorDisplayName(item: any, currentUserOpenId: string): string {
  const uploaderOpenid = String((item && (item._openid || item.author)) || '')
  if (uploaderOpenid === ADMIN_OPENID) {
    return 'TimelyRain'
  }
  if (uploaderOpenid && uploaderOpenid === currentUserOpenId) {
    return '我分享的'
  }
  return String((item && item.nickname) || '').trim() || '细无声'
}

Page({
  data: {
    material: null as any,
    likes: 0,
    favorites: 0,
    views: 0,
    liked: false,
    collected: false,
    isLoading: true,
    canEdit: false,
    canDelete: false,
    aiGuideLoading: false,
  },

  async ensureOpenid() {
    const app = getApp() as any
    const existed = app.globalData && app.globalData.openid ? String(app.globalData.openid) : ''
    if (existed) return existed
    try {
      const res = await wx.cloud.callFunction({ name: 'getOpenid' })
      const result: any = res && (res as any).result ? (res as any).result : {}
      const openid = String((result && result.openid) || '')
      app.globalData.openid = openid || null
      return openid
    } catch (err) {
      console.error('material ensureOpenid fail', err)
      return ''
    }
  },

  async loadUserActionState(materialId: string, openid: string) {
    if (!materialId || !openid) {
      this.setData({ liked: false, collected: false })
      return
    }
    try {
      const db = wx.cloud.database()
      const res = await db.collection('user_actions').where({ fileId: materialId, openid: openid }).limit(1).get()
      const row = res.data && res.data.length ? res.data[0] : null
      this.setData({
        liked: !!(row && row.liked),
        collected: !!(row && row.collected)
      })
    } catch (err) {
      console.error('loadUserActionState fail', err)
      this.setData({ liked: false, collected: false })
    }
  },

  onLoad(options: { id?: string }) {
    if (options.id) {
      this.loadMaterialDetail(options.id)
    } else {
      wx.showToast({ title: '参数错误', icon: 'error' })
      wx.navigateBack()
    }
  },

  async ensureCloudReady() {
    const app = getApp() as any
    if (app.globalData && app.globalData.initPromise) {
      await app.globalData.initPromise
    }
    if (!(app.globalData && app.globalData.cloudReady)) {
      console.warn('cloudReady=false，继续执行下载/查询前的兼容等待')
    }
  },

  async loadMaterialDetail(id: string) {
    this.setData({ isLoading: true })
    await this.ensureCloudReady()
    const db = wx.cloud.database()
    const app = getApp() as any
    const currentUserOpenid = (app.globalData && app.globalData.openid) ? app.globalData.openid : ''
    const isAdmin = !!(app.globalData && app.globalData.isAdmin)

    try {
      const storedMaterial = wx.getStorageSync('selectedMaterial')
      if (storedMaterial && storedMaterial._id === id && storedMaterial.filePath) {
        const categories = (app.globalData && app.globalData.categories) ? app.globalData.categories : []
        const category = categories.find((cat: any) => cat._id === storedMaterial.categoryId)
        const categoryName = category ? category.name : storedMaterial.categoryId

        const storedUploaderOpenid = String((storedMaterial._openid || storedMaterial.author) || '')

        this.setData({
          material: {
            id: storedMaterial._id,
            title: storedMaterial.title,
            author: storedMaterial.author,
            _openid: storedUploaderOpenid,
            nickname: storedMaterial.nickname || '',
            authorDisplayName: getAuthorDisplayName(storedMaterial, currentUserOpenid),
            categoryId: storedMaterial.categoryId,
            categoryName,
            filePath: storedMaterial.filePath,
            createTime: storedMaterial.createTime,
            likeCount: Number(storedMaterial.likeCount || 0),
            favoriteCount: Number(storedMaterial.favoriteCount || 0),
            isApproved: storedMaterial.isApproved,
          },
          likes: Number(storedMaterial.likeCount || 0),
          favorites: Number(storedMaterial.favoriteCount || 0),
          views: 0,
          liked: false,
          collected: false,
          canEdit: isAdmin || (storedUploaderOpenid === currentUserOpenid && storedMaterial.isApproved === 0),
          canDelete: isAdmin || (storedUploaderOpenid === currentUserOpenid && storedMaterial.isApproved === 0),
          isLoading: false,
        })
        await this.loadUserActionState(String(storedMaterial._id || ''), String(currentUserOpenid || ''))
        wx.removeStorageSync('selectedMaterial')
        return
      }

      const res = await db.collection('study_files').doc(id).get()
      const material = res.data
      if (material) {
        const materialUploaderOpenid = String((material._openid || material.author) || '')
        // 检查权限
        const isAuthor = materialUploaderOpenid === currentUserOpenid
        const isPending = material.isApproved === 0
        const canEdit = isAdmin || (isAuthor && isPending)
        const canDelete = isAdmin || (isAuthor && isPending)

        // 获取分类名称
        const categories = (app.globalData && app.globalData.categories) ? app.globalData.categories : []
        const category = categories.find((cat: any) => cat._id === material.categoryId)
        const categoryName = category ? category.name : material.categoryId

        this.setData({
          material: {
            id: material._id,
            title: material.title,
            author: material.author,
            _openid: materialUploaderOpenid,
            nickname: material.nickname || '',
            authorDisplayName: getAuthorDisplayName(material, currentUserOpenid),
            categoryId: material.categoryId,
            categoryName: categoryName,
            filePath: material.filePath,
            createTime: material.createTime,
            likeCount: Number(material.likeCount || 0),
            favoriteCount: Number(material.favoriteCount || 0),
            isApproved: material.isApproved
          },
          likes: Number(material.likeCount || 0),
          favorites: Number(material.favoriteCount || 0),
          views: 0,
          liked: false,
          collected: false,
          canEdit,
          canDelete,
          isLoading: false
        })
        await this.loadUserActionState(String(material._id || ''), String(currentUserOpenid || ''))
      } else {
        this.setData({ isLoading: false })
        wx.showToast({ title: '资料不存在', icon: 'error' })
        wx.navigateBack()
      }
    } catch (err) {
      console.error('加载详情失败', err)
      this.setData({ isLoading: false })
      wx.showToast({ title: '加载失败', icon: 'error' })
      wx.navigateBack()
    }
  },

  async onLike() {
    const openid = await this.ensureOpenid()
    const materialId = String((this.data.material && this.data.material.id) || '')
    if (!openid || !materialId) {
      wx.showToast({ title: '请先登录后再操作', icon: 'none' })
      return
    }
    const db = wx.cloud.database()
    const _ = db.command
    const nextLiked = !this.data.liked
    try {
      const actionRes = await db.collection('user_actions').where({ fileId: materialId, openid: openid }).limit(1).get()
      const actionDoc = actionRes.data && actionRes.data.length ? actionRes.data[0] : null
      if (actionDoc) {
        await db.collection('user_actions').doc(actionDoc._id).update({
          data: {
            liked: nextLiked,
            updateTime: db.serverDate()
          }
        })
      } else {
        await db.collection('user_actions').add({
          data: {
            fileId: materialId,
            openid: openid,
            liked: nextLiked,
            collected: false,
            createTime: db.serverDate(),
            updateTime: db.serverDate()
          }
        })
      }
      await db.collection('study_files').doc(materialId).update({
        data: {
          likeCount: _.inc(nextLiked ? 1 : -1)
        }
      })
      const likes = Math.max(0, this.data.likes + (nextLiked ? 1 : -1))
      this.setData({ liked: nextLiked, likes: likes })
      wx.showToast({ title: nextLiked ? '已点赞' : '已取消赞', icon: 'success' })
    } catch (err) {
      console.error('onLike fail', err)
      wx.showToast({ title: '操作失败，请稍后重试', icon: 'error' })
    }
  },

  async onCollect() {
    const openid = await this.ensureOpenid()
    const materialId = String((this.data.material && this.data.material.id) || '')
    if (!openid || !materialId) {
      wx.showToast({ title: '请先登录后再操作', icon: 'none' })
      return
    }
    const db = wx.cloud.database()
    const _ = db.command
    const nextCollected = !this.data.collected
    try {
      const actionRes = await db.collection('user_actions').where({ fileId: materialId, openid: openid }).limit(1).get()
      const actionDoc = actionRes.data && actionRes.data.length ? actionRes.data[0] : null
      if (actionDoc) {
        await db.collection('user_actions').doc(actionDoc._id).update({
          data: {
            collected: nextCollected,
            updateTime: db.serverDate()
          }
        })
      } else {
        await db.collection('user_actions').add({
          data: {
            fileId: materialId,
            openid: openid,
            liked: false,
            collected: nextCollected,
            createTime: db.serverDate(),
            updateTime: db.serverDate()
          }
        })
      }
      await db.collection('study_files').doc(materialId).update({
        data: {
          favoriteCount: _.inc(nextCollected ? 1 : -1)
        }
      })
      const favorites = Math.max(0, this.data.favorites + (nextCollected ? 1 : -1))
      this.setData({ collected: nextCollected, favorites: favorites })
      wx.showToast({ title: nextCollected ? '已收藏' : '已取消收藏', icon: 'success' })
    } catch (err) {
      console.error('onCollect fail', err)
      wx.showToast({ title: '操作失败，请稍后重试', icon: 'error' })
    }
  },

  async onAIGuide() {
    const material = this.data.material || {}
    const title = String(material.title || '').trim()
    if (!title) {
      wx.showToast({ title: '资料标题为空', icon: 'none' })
      return
    }
    const openid = await this.ensureOpenid()
    const sessionId = `guide-${openid || 'guest'}-${String(material.id || 'unknown')}`
    this.setData({ aiGuideLoading: true })
    wx.showLoading({ title: '小雨点思考中...' })
    try {
      const res: any = await wx.cloud.callFunction({
        name: 'arkAssistant',
        data: {
          sessionId: sessionId,
          useServerHistory: true,
          content: `请以湖大金牌讲师口吻，对资料《${title}》做智能导读：输出3条核心考点预测，每条包含“考点标题 + 高频提问 + 备考建议”，总字数控制在220字以内。`
        }
      })
      const result = res && res.result ? res.result : null
      if (result && result.success) {
        wx.showModal({
          title: 'AI 帮读',
          content: String(result.reply || '暂无结果'),
          showCancel: false,
          confirmText: '知道了'
        })
      } else {
        wx.showToast({ title: 'AI 服务暂不可用', icon: 'none' })
      }
    } catch (err) {
      console.error('onAIGuide fail', err)
      wx.showToast({ title: 'AI 调用失败', icon: 'error' })
    } finally {
      wx.hideLoading()
      this.setData({ aiGuideLoading: false })
    }
  },

  onShare() {
    wx.showActionSheet({
      itemList: ['分享到聊天', '分享到朋友圈', '复制链接'],
      success: () => {
        wx.showToast({ title: '分享成功', icon: 'success' })
      },
      fail: () => {
        wx.showToast({ title: '分享失败', icon: 'error' })
      }
    })
  },

  async onDownload() {
    await this.ensureCloudReady()
    const material = this.data.material || {}
    const fileID = material.filePath
    const title = material.title || '未命名文件'

    console.log('开始下载资料：' + title)
    console.log('文件云路径：' + fileID)

    if (!fileID || !String(fileID).trim()) {
      console.error('下载失败：filePath 为空', material)
      wx.showToast({ title: '文件不存在', icon: 'error' })
      return
    }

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

    const downloadByFileID = (fileID: string) => {
      return new Promise<string>((resolve, reject) => {
        wx.cloud.downloadFile({
          fileID,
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

    const increaseDownloadCount = async () => {
      const materialId = String((this.data.material && this.data.material.id) || '')
      if (!materialId) return
      const db = wx.cloud.database()
      const _ = db.command
      await db.collection('study_files').doc(materialId).update({
        data: {
          downloadCount: _.inc(1)
        }
      })
      const currentMaterial = this.data.material || {}
      const currentCount = Number(currentMaterial.downloadCount || 0)
      this.setData({
        material: {
          ...currentMaterial,
          downloadCount: currentCount + 1
        }
      })
    }

    try {
      let localTempPath = ''

      if (/^cloud:/.test(normalizedFileID)) {
        localTempPath = await downloadByFileID(normalizedFileID)
      } else if (/^https?:\/\//.test(normalizedFileID)) {
        localTempPath = await new Promise<string>((resolve, reject) => {
          wx.downloadFile({
            url: normalizedFileID,
            success: (res: any) => {
              if (res.statusCode === 200 && res.tempFilePath) resolve(res.tempFilePath)
              else reject({ errCode: res.statusCode || -1, errMsg: 'downloadFile 返回异常' })
            },
            fail: (err) => reject(err)
          })
        })
      } else {
        localTempPath = normalizedFileID
      }

      const savePath = await writeFile(localTempPath)

      // 下载成功后立即统计下载量，实现数据闭环。
      try {
        await increaseDownloadCount()
      } catch (countErr) {
        console.error('downloadCount 自增失败', countErr)
      }

      wx.hideLoading()
      wx.showModal({
        title: '下载成功',
        content: '文件已保存，请在预览界面点击右上角菜单进行转发或保存。',
        confirmText: '去预览',
        cancelText: '关闭',
        success: async (res) => {
          if (res.confirm) {
            await openDocument(savePath)
          }
        }
      })
    } catch (err: any) {
      wx.hideLoading()
      console.error('下载/预览失败', normalizedFileID, err)
      const errCode = err && err.errCode ? err.errCode : 0
      const message = errCode === -403003 ? '文件链接失效，请联系管理员' : '下载失败，请重试'
      wx.showToast({ title: message, icon: 'error' })
    }
  },

  onEdit() {
    if (!this.data.canEdit) {
      wx.showToast({ title: '无编辑权限', icon: 'error' })
      return
    }
    // 跳转到编辑页面，传递资料ID
    wx.navigateTo({
      url: `/pages/index/index?editId=${this.data.material.id}`,
      fail: () => {
        wx.showToast({ title: '页面跳转失败', icon: 'error' })
      }
    })
  },

  onDelete() {
    if (!this.data.canDelete) {
      wx.showToast({ title: '无删除权限', icon: 'error' })
      return
    }

    wx.showModal({
      title: '确认删除',
      content: '删除后无法恢复，确定要删除吗？',
      success: (res) => {
        if (res.confirm) {
          this.confirmDelete()
        }
      }
    })
  },

  async confirmDelete() {
    const materialId = this.data.material.id
    const fileID = this.data.material.filePath
    const app = getApp() as any
    const isAdmin = !!(app.globalData && app.globalData.isAdmin)

    wx.showLoading({ title: '删除中...' })

    try {
      const db = wx.cloud.database()

      if (isAdmin) {
        // 管理员硬删除
        await db.collection('study_files').doc(materialId).remove()
        // 删除云存储文件
        if (fileID) {
          await wx.cloud.deleteFile({ fileList: [fileID] })
        }
        wx.showToast({ title: '删除成功', icon: 'success' })
      } else {
        // 普通用户软删除（仅限待审核资料）
        await db.collection('study_files').doc(materialId).update({
          data: { isDeleted: true }
        })
        wx.showToast({ title: '删除成功', icon: 'success' })
      }

      wx.navigateBack()
    } catch (err) {
      console.error('删除失败', err)
      wx.hideLoading()
      wx.showToast({ title: '删除失败', icon: 'error' })
    }
  },

  onImageLongPress() {
    wx.showActionSheet({
      itemList: ['保存到相册'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.saveImageToAlbum()
        }
      }
    })
  },

  saveImageToAlbum() {
    const fileID = this.data.material && this.data.material.filePath ? this.data.material.filePath : ''
    if (!fileID) {
      wx.showToast({ title: '图片不存在', icon: 'error' })
      return
    }
    wx.showLoading({ title: '保存中...' })
    wx.cloud.downloadFile({
      fileID,
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => {
            wx.hideLoading()
            wx.showToast({ title: '保存成功', icon: 'success' })
          },
          fail: (err) => {
            wx.hideLoading()
            if (err.errMsg && err.errMsg.includes('auth')) {
              wx.showModal({
                title: '权限不足',
                content: '请开启相册权限',
                showCancel: false
              })
            } else {
              wx.showToast({ title: '保存失败', icon: 'error' })
            }
          }
        })
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '下载失败', icon: 'error' })
      }
    })
  }
})