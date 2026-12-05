-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "costPrice" DECIMAL(65,30);

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "unitCostApplied" DECIMAL(65,30);

-- CreateIndex
CREATE UNIQUE INDEX "Product_barcode_key" ON "Product"("barcode");

