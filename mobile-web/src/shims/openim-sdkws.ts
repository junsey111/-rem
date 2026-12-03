// 桥接 @openim/client-sdk@3.8.3-hotfix.0 对仅含类型声明子路径的运行时枚举导入，避免 pnpm 下无法直接解析传递依赖 @openim/protocol
export const PullOrder = {
  PullOrderAsc: 0,
  PullOrderDesc: 1,
  UNRECOGNIZED: -1,
  0: 'PullOrderAsc',
  1: 'PullOrderDesc',
  '-1': 'UNRECOGNIZED',
} as const;
