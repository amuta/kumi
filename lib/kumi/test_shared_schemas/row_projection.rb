# frozen_string_literal: true

module Kumi
  module TestSharedSchemas
    module RowProjection
      extend Kumi::Schema

      schema do
        input do
          array :records do
            hash :user do
              integer :uid
            end
          end
        end

        value :other_uid, cross(input.records.user.uid)
        value :offset_uid, outer(input.records.user.uid) + 1
      end
    end
  end
end
