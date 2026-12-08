# ==============================================================================
# DOCKERFILE FOR HOA VIẾNG BLACKSTONES PLATFORM (NODE 22 ALPINE)
# ==============================================================================
FROM node:22-alpine AS production

WORKDIR /app

# Thiết lập biến môi trường production
ENV NODE_ENV=production
ENV PORT=2000
ENV HOST=0.0.0.0

# Sao chép package.json và cài đặt dependencies (nếu có)
COPY package*.json ./

# Sao chép toàn bộ mã nguồn
COPY . .

# Tạo thư mục uploads và backups
RUN mkdir -p /app/public/uploads /app/backups

# Expose cổng 2000
EXPOSE 2000

# Khởi chạy ứng dụng
CMD ["node", "server.js"]
