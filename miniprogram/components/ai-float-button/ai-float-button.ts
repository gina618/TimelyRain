Component({
  properties: {
    // 是否显示组件
    show: {
      type: Boolean,
      value: true
    },
    // 默认位置 - 右下角
    defaultPosition: {
      type: Object,
      value: {
        x: 600,  // 750rpx屏幕宽度下，600rpx为右下角位置
        y: 1200  // 根据屏幕高度动态调整
      }
    }
  },

  data: {
    // 是否展开
    isExpanded: false,
    // 当前位置
    position: {
      x: 600,
      y: 1200
    },
    // 拖动状态
    isDragging: false,
    // 拖动起始位置
    startX: 0,
    startY: 0,
    // 屏幕尺寸
    windowWidth: 750,
    windowHeight: 1334
  },

  lifetimes: {
    attached() {
      // 获取屏幕尺寸
      const systemInfo = wx.getSystemInfoSync()
      this.setData({
        windowWidth: systemInfo.windowWidth,
        windowHeight: systemInfo.windowHeight,
        position: {
          x: this.properties.defaultPosition.x,
          y: Math.min(
            this.properties.defaultPosition.y,
            systemInfo.windowHeight - 150 // 确保不超出屏幕底部
          )
        }
      })
      
      // 从本地存储读取位置
      this.loadPositionFromStorage()
    }
  },

  methods: {
    // 切换展开/收起状态
    toggleExpanded() {
      if (this.data.isDragging) return
      
      this.setData({
        isExpanded: !this.data.isExpanded
      })
      
      // 收起时保存位置到本地存储
      if (!this.data.isExpanded) {
        this.savePositionToStorage()
      }
    },

    // AI入口点击事件
    onAiEntryTap() {
      wx.navigateTo({
        url: '/pages/ai/ai'
      })
      this.setData({
        isExpanded: false
      })
    },

    // 触摸移动事件 - 实现拖动
    onTouchMove(e: any) {
      if (!this.data.isExpanded) return
      
      const touch = e.touches[0]
      const { windowWidth, windowHeight } = this.data
      
      if (!this.data.isDragging) {
        this.setData({
          isDragging: true,
          startX: touch.clientX - this.data.position.x,
          startY: touch.clientY - this.data.position.y
        })
      }
      
      // 计算新位置，限制在屏幕范围内
      let newX = touch.clientX - this.data.startX
      let newY = touch.clientY - this.data.startY
      
      // 限制在屏幕范围内
      newX = Math.max(0, Math.min(newX, windowWidth - 100)) // 100rpx为按钮宽度
      newY = Math.max(0, Math.min(newY, windowHeight - 100)) // 100rpx为按钮高度
      
      this.setData({
        position: {
          x: newX,
          y: newY
        }
      })
    },

    // 触摸结束事件
    onTouchEnd() {
      if (this.data.isDragging) {
        this.setData({
          isDragging: false
        })
        // 保存位置到本地存储
        this.savePositionToStorage()
      }
    },

    // 保存位置到本地存储
    savePositionToStorage() {
      try {
        wx.setStorageSync('aiFloatButtonPosition', this.data.position)
      } catch (error) {
        console.error('保存AI悬浮按钮位置失败:', error)
      }
    },

    // 从本地存储加载位置
    loadPositionFromStorage() {
      try {
        const savedPosition = wx.getStorageSync('aiFloatButtonPosition')
        if (savedPosition) {
          const { windowWidth, windowHeight } = this.data
          // 确保位置在屏幕范围内
          const validatedPosition = {
            x: Math.max(0, Math.min(savedPosition.x, windowWidth - 100)),
            y: Math.max(0, Math.min(savedPosition.y, windowHeight - 100))
          }
          this.setData({
            position: validatedPosition
          })
        }
      } catch (error) {
        console.error('加载AI悬浮按钮位置失败:', error)
      }
    },

    // 重置到默认位置
    resetToDefaultPosition() {
      const { windowWidth, windowHeight } = this.data
      this.setData({
        position: {
          x: windowWidth - 100,  // 右下角
          y: windowHeight - 200   // 离底部一定距离
        }
      })
      this.savePositionToStorage()
    }
  }
})