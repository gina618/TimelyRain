// utils/api.ts
// API相关的工具函数

/**
 * 搜索学习资料
 */
export function searchMaterials(keyword: string) {
  return new Promise((resolve, reject) => {
    // TODO: 实现搜索逻辑
    resolve([])
  })
}

/**
 * 获取学习资料列表
 */
export function getMaterials(page: number = 1, pageSize: number = 10) {
  return new Promise((resolve, reject) => {
    // TODO: 实现获取资料列表逻辑
    resolve([])
  })
}

/**
 * 获取资料详情
 */
export function getMaterialDetail(id: number) {
  return new Promise((resolve, reject) => {
    // TODO: 实现获取资料详情逻辑
    resolve({})
  })
}

/**
 * 收藏资料
 */
export function collectMaterial(id: number) {
  return new Promise((resolve, reject) => {
    // TODO: 实现收藏逻辑
    resolve(true)
  })
}

/**
 * 取消收藏
 */
export function uncollectMaterial(id: number) {
  return new Promise((resolve, reject) => {
    // TODO: 实现取消收藏逻辑
    resolve(true)
  })
}

/**
 * 下载资料
 */
export function downloadMaterial(id: number) {
  return new Promise((resolve, reject) => {
    // TODO: 实现下载逻辑
    resolve({ url: '' })
  })
}

/**
 * 获取分类列表
 */
export function getCategories() {
  return new Promise((resolve, reject) => {
    // TODO: 实现获取分类列表逻辑
    resolve([])
  })
}
