export type ThemeMode = 'sage' | 'dark' | 'cream';

export interface AuthState {
  uid: string;
  cid: string;
  username?: string;
  avatar?: string;
  loggedIn: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number;
  baseUrl: string;
  autoCheckIn: boolean;
  showSignatures: boolean;
  showImages: boolean;
}

export interface ForumItem {
  fid: number;
  stid?: number;
  id: string;
  name: string;
  info?: string;
  iconUrl: string;
  parentName?: string;
}

export interface ForumGroup {
  id: string;
  name: string;
  forums: ForumItem[];
}

export interface ForumCategory {
  id: string;
  name: string;
  groups: ForumGroup[];
}

export interface TopicTitleStyle {
  color?: 'red' | 'blue' | 'green' | 'orange' | 'silver';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface TopicItem {
  tid: number;
  fid: number;
  stid?: number;
  subject: string;
  titleStyle: TopicTitleStyle;
  parentForumName?: string;
  author: string;
  authorId: string;
  lastPoster: string;
  postDate: number;
  lastPost: number;
  replies: number;
  isTopped?: boolean;
  isLocked?: boolean;
  isDigest?: boolean;
  hasAttachment?: boolean;
  recommend?: number;
}

export interface TopicListResponse {
  forumName: string;
  fid: number;
  stid?: number;
  totalRows: number;
  perPage: number;
  page: number;
  totalPages: number;
  topics: TopicItem[];
  subForums: ForumItem[];
  toppedTid?: number;
}

export interface PostUser {
  uid: string;
  username: string;
  avatar: string;
  postNum: number;
  money: number;
  rvrc: number;
  groupName: string;
  regDate: number;
  isAnonymous?: boolean;
  signature?: string;
}

export interface PostAttachment {
  url: string;
  name: string;
  thumbUrl?: string;
  ext?: string;
  size?: number;
}

export interface PostItem {
  pid: number;
  tid: number;
  fid: number;
  floor: number;
  subject?: string;
  content: string;
  postDate: number;
  score: number;
  voteState?: 'up' | 'down' | 'none';
  authorId: string;
  user: PostUser;
  device: 'android' | 'ios' | 'desktop';
  alterInfo?: string;
  attachments: PostAttachment[];
  comments: PostItem[];
  hotReplies: PostItem[];
}

export interface ThreadDetailResponse {
  tid: number;
  fid: number;
  subject: string;
  forumName: string;
  authorId: string;
  authorName?: string;
  totalRows: number;
  perPage: number;
  page: number;
  totalPages: number;
  posts: PostItem[];
  favorited?: boolean;
}

export interface NotificationItem {
  id: string;
  type: number;
  typeLabel: string;
  fromUid: string;
  fromUsername: string;
  tid: number;
  pid: number;
  targetPid: number;
  page: number;
  subject: string;
  timestamp: number;
}

export interface NotificationsResponse {
  unreadCount: number;
  items: NotificationItem[];
}

export interface CheckInStatus {
  checkedIn: boolean;
  continued: number;
  sum: number;
  message?: string;
}

export interface GetTopicListParams {
  fid?: number;
  stid?: number;
  page?: number;
  recommend?: boolean;
  key?: string;
  authorId?: string;
  orderByPostDate?: boolean;
  favorOnly?: boolean;
}

export interface GetThreadDetailParams {
  tid: number;
  page?: number;
  authorId?: string;
  pid?: number;
}

export interface SubmitPostParams {
  action: 'new' | 'reply' | 'quote' | 'modify';
  fid?: number;
  stid?: number;
  tid?: number;
  pid?: number;
  subject?: string;
  content: string;
  comment?: boolean;
  anonymous?: boolean;
}

export interface VotePostResult {
  delta: number;
  state: 'up' | 'down' | 'none';
}

export interface BrowseHistoryItem {
  tid: number;
  fid?: number;
  subject: string;
  forumName?: string;
  author?: string;
  authorId?: string;
  lastPage: number;
  totalPages?: number;
  visitedAt: number;
}

export interface BrowseHistoryInput {
  tid: number;
  fid?: number;
  subject: string;
  forumName?: string;
  author?: string;
  authorId?: string;
  lastPage?: number;
  totalPages?: number;
}

export interface AppBootstrapState {
  auth: AuthState;
  settings: AppSettings;
  favoriteForums: ForumItem[];
  browseHistory: BrowseHistoryItem[];
  platform: NodeJS.Platform;
}

export interface NgaApiError {
  code: 'AUTH_REQUIRED' | 'NETWORK_ERROR' | 'API_ERROR' | 'PARSE_ERROR';
  message: string;
}

export interface UserMedal {
  id?: number;
  name: string;
  description?: string;
  iconUrl: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  avatar: string;
  groupName: string;
  title?: string;
  honor?: string;
  regDate: number;
  lastVisit?: number;
  lastPost?: number;
  postNum: number;
  money: number;
  rvrc: number;
  ipLocation?: string;
  signature?: string;
  isMuted?: boolean;
  medals: UserMedal[];
  followByNum?: number;
  likeCount?: number;
  buffDescriptions?: string[];
}

export interface UserReplyItem {
  tid: number;
  pid: number;
  fid: number;
  subject: string;
  parentForumName?: string;
  content: string;
  postDate: number;
  authorId: string;
  replies: number;
}

export interface UserReplyListResponse {
  page: number;
  totalPages: number;
  totalRows: number;
  perPage: number;
  hasMore: boolean;
  items: UserReplyItem[];
}
