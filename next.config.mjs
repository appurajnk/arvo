/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "nodemailer"],
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};
export default nextConfig;
