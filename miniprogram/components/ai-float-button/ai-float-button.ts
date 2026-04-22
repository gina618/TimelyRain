// AI悬浮按钮组件逻辑 - 时雨学库UI2.0
Component({
  properties: {
    // 是否显示组件
    show: {
      type: Boolean,
      value: true
    },
    // 当前页面类型，用于判断双击功能
    pageType: {
      type: String,
      value: 'default' // default: 普通页面，detail: 详情页
    },
    // 详情页资料ID（用于AI帮读）
    materialId: {
      type: String,
      value: ''
    }
  },

  data: {
    // 是否隐藏为迷你锚点
    isHidden: false,
    // 当前位置
    position: {
      x: 600,
      y: 1200
    },
    // 拖动状态
    isDragging: false,
    // 屏幕尺寸
    windowWidth: 750,
    windowHeight: 1334,
    // 按钮尺寸
    buttonWidth: 120,
    buttonHeight: 120,
    // 触摸时间戳（用于双击检测）
    lastTapTime: 0,
    // 长按计时器
    longPressTimer: null as any,
    // 是否在详情页
    isDetailPage: false
  },

  lifetimes: {
    attached() {
      // 获取屏幕尺寸
      const systemInfo = wx.getSystemInfoSync()
      const isDetailPage = this.properties.pageType === 'detail'
      
      this.setData({
        windowWidth: systemInfo.windowWidth,
        windowHeight: systemInfo.windowHeight,
        isDetailPage: isDetailPage,
        position: {
          x: systemInfo.windowWidth - 152, // 默认右下角：屏幕宽度 - 按钮宽度(120) - 边距(32)
          y: systemInfo.windowHeight - 320 // 距底部200rpx + 安全区
        }
      })
      
      // 从本地存储读取位置和隐藏状态
      this.loadStateFromStorage()
    }
  },

  methods: {
    // 触摸开始事件
    onTouchStart() {
      this.setData({ isDragging: true })
      
      // 设置长按计时器
      const timer = setTimeout(() => {
        this.onLongPress()
      }, 2000) // 2秒长按
      
      this.setData({ longPressTimer: timer })
    },

    // 移动事件
    onMove(e: any) {
      if (this.data.isDragging) {
        this.setData({
          'position.x': e.detail.x,
          'position.y': e.detail.y
        })
      }
    },

    // 触摸结束事件 - 实现吸附边缘
    onTouchEnd() {
      // 清除长按计时器
      if (this.data.longPressTimer) {
        clearTimeout(this.data.longPressTimer)
        this.setData({ longPressTimer: null })
      }
      
      if (this.data.isDragging) {
        const { windowWidth, position, buttonWidth } = this.data
        // 计算吸附位置 - 吸附到左右边缘
        const centerX = position.x + buttonWidth / 2
        let newX = position.x
        
        if (centerX < windowWidth / 2) {
          // 吸附到左边缘
          newX = 20
        } else {
          // 吸附到右边缘
          newX = windowWidth - buttonWidth - 20
        }

        this.setData({
          isDragging: false,
          'position.x': newX
        })
        
        // 保存位置到本地存储
        this.saveStateToStorage()
      }
    },

    // 按钮点击事件（单击/双击）
    onButtonTap() {
      if (this.data.isDragging) return
      
      const currentTime = Date.now()
      const timeDiff = currentTime - this.data.lastTapTime
      
      if (timeDiff < 300) {
        // 双击事件（300ms内两次点击）
        this.onDoubleTap()
      } else {
        // 单击事件
        this.onSingleTap()
      }
      
      this.setData({ lastTapTime: currentTime })
    },

    // 单击事件
    onSingleTap() {
      if (this.data.isHidden) {
        // 如果隐藏，恢复显示
        this.setData({ isHidden: false })
        this.saveStateToStorage()
        wx.showToast({ title: '已显示悬浮按钮', icon: 'success', duration: 1000 })
      } else {
        // 跳转到AI助手页面
        wx.navigateTo({
          url: '/pages/ai/ai'
        })
      }
    },

    // 双击事件（仅详情页有效）
    onDoubleTap() {
      if (!this.data.isDetailPage) return
      
      const materialId = this.properties.materialId
      if (!materialId) {
        wx.showToast({ title: '请先选择资料', icon: 'none' })
        return
      }
      
      // 触发AI帮读事件
      this.triggerEvent('onAiRead', { materialId })
      
      wx.showToast({ 
        title: '正在调用AI帮读...', 
        icon: 'loading',
        duration: 1500 
      })
    },

    // 长按事件（隐藏为迷你锚点）
    onLongPress() {
      this.setData({ 
        isHidden: true,
        isDragging: false
      })
      
      // 保存状态到本地存储
      this.saveStateToStorage()
      
      wx.showToast({ 
        title: '已隐藏，点击锚点恢复', 
        icon: 'success',
        duration: 2000 
      })
    },

    // 保存状态到本地存储
    saveStateToStorage() {
      try {
        const state = {
          position: this.data.position,
          isHidden: this.data.isHidden,
          lastUpdate: Date.now()
        }
        wx.setStorageSync('aiFloatButtonState', state)
      } catch (error) {
        console.error('保存AI悬浮按钮状态失败:', error)
      }
    },

    // 从本地存储加载状态
    loadStateFromStorage() {
      try {
        const savedState = wx.getStorageSync('aiFloatButtonState')
        if (savedState) {
          const { windowWidth, windowHeight, buttonWidth, buttonHeight } = this.data
          // 确保位置在屏幕范围内
          const validatedPosition = {
            x: Math.max(20, Math.min(savedState.position.x, windowWidth - buttonWidth - 20)),
            y: Math.max(100, Math.min(savedState.position.y, windowHeight - buttonHeight - 200))
          }
          this.setData({
            position: validatedPosition,
            isHidden: savedState.isHidden || false
          })
        }
      } catch (error) {
        console.error('加载AI悬浮按钮状态失败:', error)
      }
    }
  }
})